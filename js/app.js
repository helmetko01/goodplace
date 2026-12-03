/**
 * GoodPlace 메인 애플리케이션 컨트롤러
 * 이벤트 바인딩, 실시간 웹 검색 실행, 로컬 스토리지(최근 검색/스크랩북/다크모드),
 * URL 파라미터 동기화(?q=여행지)를 총괄합니다.
 */
window.GoodPlace = window.GoodPlace || {};

window.GoodPlace.App = (function () {
  'use strict';

  const { STORAGE_KEYS } = window.GoodPlace.Config;
  const WebSearch = window.GoodPlace.WebSearch;
  const BlogWriter = window.GoodPlace.BlogWriter;
  const UI = window.GoodPlace.UI;

  /** 현재 진행 중인 검색 요청 ID (경합 방지) */
  let activeRequestId = 0;

  /** 로컬 스토리지 안전 읽기 */
  function loadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  /** 로컬 스토리지 안전 쓰기 */
  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // 스토리지 비활성화 환경 무시
    }
  }

  /** 최근 검색어 저장 및 UI 반영 */
  function recordRecentSearch(query) {
    const list = loadStorage(STORAGE_KEYS.RECENT_SEARCHES, []);
    const next = [query, ...list.filter((item) => item !== query)].slice(0, 8);
    saveStorage(STORAGE_KEYS.RECENT_SEARCHES, next);
    UI.renderRecentSearches(next, handleSearch, handleClearRecent);
  }

  function handleClearRecent() {
    saveStorage(STORAGE_KEYS.RECENT_SEARCHES, []);
    UI.renderRecentSearches([], handleSearch, handleClearRecent);
    UI.showToast('최근 검색 기록을 삭제했습니다.');
  }

  /** 스크랩북 조회/토글/삭제 */
  function getBookmarks() {
    return loadStorage(STORAGE_KEYS.BOOKMARKS, []);
  }

  function isBookmarked(query) {
    return getBookmarks().some((b) => b.query === query);
  }

  function toggleBookmark(post) {
    const list = getBookmarks();
    const exists = list.some((b) => b.query === post.query);
    let next;
    if (exists) {
      next = list.filter((b) => b.query !== post.query);
      UI.showToast(`'${post.destinationName}' 스크랩을 해제했습니다.`);
    } else {
      next = [
        {
          query: post.query,
          destinationName: post.destinationName,
          dateLabel: post.dateLabel,
          heroUrl: post.heroPhoto?.thumbUrl || post.heroPhoto?.url || '',
          spotTitles: post.chapters.map((c) => c.title)
        },
        ...list
      ].slice(0, 20);
      UI.showToast(`'${post.destinationName}' 여행기를 스크랩북에 저장했습니다.`);
    }
    saveStorage(STORAGE_KEYS.BOOKMARKS, next);
    refreshBookmarksUI();
    return !exists;
  }

  function deleteBookmark(query) {
    const next = getBookmarks().filter((b) => b.query !== query);
    saveStorage(STORAGE_KEYS.BOOKMARKS, next);
    refreshBookmarksUI();
    UI.showToast('스크랩북에서 삭제했습니다.');
  }

  function refreshBookmarksUI() {
    UI.renderBookmarksModal(
      getBookmarks(),
      (query) => {
        closeBookmarksModal();
        handleSearch(query);
      },
      deleteBookmark
    );
  }

  function openBookmarksModal() {
    refreshBookmarksUI();
    const modal = document.getElementById('bookmarksModal');
    if (modal) {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
    }
  }

  function closeBookmarksModal() {
    const modal = document.getElementById('bookmarksModal');
    if (modal) {
      modal.hidden = true;
      document.body.style.overflow = '';
    }
  }

  /** 공유 링크 복사 */
  async function handleShare(post) {
    const url = new URL(window.location.href);
    url.searchParams.set('q', post.query);
    const shareLink = url.toString();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareLink);
        UI.showToast('여행 블로그 공유 링크를 클립보드에 복사했습니다.');
      } else {
        UI.showToast(`공유 주소: ${shareLink}`);
      }
    } catch (_) {
      UI.showToast('링크 복사를 지원하지 않는 환경입니다.');
    }
  }

  /** Markdown 파일 다운로드 */
  function handleExportMarkdown(post) {
    const md = BlogWriter.toMarkdown(post);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GoodPlace-${post.destinationName}-여행기.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    UI.showToast(`'${post.destinationName}' 블로그를 Markdown으로 저장했습니다.`);
  }

  /** URL 쿼리 파라미터 동기화 */
  function syncUrlQuery(query) {
    try {
      const url = new URL(window.location.href);
      if (query) {
        url.searchParams.set('q', query);
      } else {
        url.searchParams.delete('q');
      }
      window.history.replaceState({}, '', url.toString());
    } catch (_) {
      // file:// 환경 등에서 replaceState 제한 시 무시
    }
  }

  /** 랜딩 페이지로 복귀 */
  function goToLanding() {
    activeRequestId += 1;
    UI.setView('landing');
    syncUrlQuery('');
    document.title = 'GoodPlace — 실시간 웹 검색 추천 여행지 블로그';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /**
   * 핵심 실행 흐름: 여행지 검색 -> 인기 명소 5곳 & 사진 웹 수집 -> 1인칭 블로그 출력
   * @param {string} rawQuery 사용자 입력 여행 장소
   */
  async function handleSearch(rawQuery) {
    const query = String(rawQuery || '').trim();
    if (!query) {
      UI.showToast('여행 장소를 입력해 주세요. (예: 제주도, 경주, 교토, 파리)');
      return;
    }

    const requestId = ++activeRequestId;

    // 상단 및 랜딩 입력창 값 동기화
    const landingInput = document.getElementById('landingSearchInput');
    const headerInput = document.getElementById('headerSearchInput');
    if (landingInput) landingInput.value = query;
    if (headerInput) headerInput.value = query;

    UI.setView('loading');
    UI.updateLoadingStatus(query, '실시간 웹 검색을 시작하고 있어요...');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      const searchResult = await WebSearch.searchDestinationAndTop5(query, (stepMsg) => {
        if (requestId === activeRequestId) {
          UI.updateLoadingStatus(query, stepMsg);
        }
      });

      if (requestId !== activeRequestId) return;

      const blogPost = BlogWriter.composeBlogPost(searchResult);
      recordRecentSearch(query);
      syncUrlQuery(query);
      document.title = `${blogPost.destinationName} 인기 명소 ${blogPost.spotCount}곳 여행기 | GoodPlace`;

      UI.renderBlogPost(blogPost, {
        isBookmarked: isBookmarked(blogPost.query),
        onBackToLanding: goToLanding,
        onToggleBookmark: toggleBookmark,
        onShare: handleShare,
        onExportMarkdown: handleExportMarkdown,
        onNewSearch: handleSearch
      });
    } catch (err) {
      if (requestId !== activeRequestId) return;
      console.error('[GoodPlace] 여행지 검색 오류:', err);
      UI.renderError(
        err?.message || `'${query}' 여행 정보를 불러오는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.`,
        goToLanding
      );
    }
  }

  /** 다크/라이트 테마 초기화 및 전환 */
  function initTheme() {
    const saved = loadStorage(STORAGE_KEYS.THEME, '');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    applyTheme(theme);

    const toggleBtn = document.getElementById('themeToggleBtn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        const next = current === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        saveStorage(STORAGE_KEYS.THEME, next);
      });
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const toggleBtn = document.getElementById('themeToggleBtn');
    if (toggleBtn) {
      toggleBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
      toggleBtn.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
    }
  }

  /** 앱 전체 초기화 */
  function init() {
    initTheme();
    UI.renderLandingDiscovery(handleSearch);
    UI.renderRecentSearches(loadStorage(STORAGE_KEYS.RECENT_SEARCHES, []), handleSearch, handleClearRecent);
    refreshBookmarksUI();

    // 로고 클릭 시 랜딩으로 이동
    const logoLink = document.getElementById('brandLogoLink');
    if (logoLink) {
      logoLink.addEventListener('click', (e) => {
        e.preventDefault();
        goToLanding();
      });
    }

    // 랜딩 검색 폼
    const landingForm = document.getElementById('landingSearchForm');
    if (landingForm) {
      landingForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('landingSearchInput');
        if (input) handleSearch(input.value);
      });
    }

    // 헤더 검색 폼
    const headerForm = document.getElementById('headerSearchForm');
    if (headerForm) {
      headerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('headerSearchInput');
        if (input) handleSearch(input.value);
      });
    }

    // 스크랩북 모달 이벤트
    const openBookmarksBtn = document.getElementById('openBookmarksBtn');
    if (openBookmarksBtn) openBookmarksBtn.addEventListener('click', openBookmarksModal);

    const closeBookmarksBtn = document.getElementById('closeBookmarksBtn');
    if (closeBookmarksBtn) closeBookmarksBtn.addEventListener('click', closeBookmarksModal);

    const bookmarksModal = document.getElementById('bookmarksModal');
    if (bookmarksModal) {
      bookmarksModal.addEventListener('click', (e) => {
        if (e.target === bookmarksModal) closeBookmarksModal();
      });
    }

    // 라이트박스 이벤트
    const lightboxClose = document.getElementById('lightboxCloseBtn');
    const lightboxPrev = document.getElementById('lightboxPrevBtn');
    const lightboxNext = document.getElementById('lightboxNextBtn');
    const lightboxModal = document.getElementById('lightboxModal');

    if (lightboxClose) lightboxClose.addEventListener('click', UI.closeLightbox);
    if (lightboxPrev) lightboxPrev.addEventListener('click', () => UI.stepLightbox(-1));
    if (lightboxNext) lightboxNext.addEventListener('click', () => UI.stepLightbox(1));
    if (lightboxModal) {
      lightboxModal.addEventListener('click', (e) => {
        if (e.target === lightboxModal) UI.closeLightbox();
      });
    }

    // 키보드 단축키 (ESC 모달 닫기, 좌우 화살표 라이트박스 이동)
    document.addEventListener('keydown', (e) => {
      const lbOpen = lightboxModal && !lightboxModal.hidden;
      const bmOpen = bookmarksModal && !bookmarksModal.hidden;
      if (e.key === 'Escape') {
        if (lbOpen) UI.closeLightbox();
        if (bmOpen) closeBookmarksModal();
      } else if (lbOpen && e.key === 'ArrowLeft') {
        UI.stepLightbox(-1);
      } else if (lbOpen && e.key === 'ArrowRight') {
        UI.stepLightbox(1);
      }
    });

    // URL 파라미터(?q=여행지)가 있으면 자동 검색 실행
    try {
      const params = new URLSearchParams(window.location.search);
      const initialQuery = params.get('q');
      if (initialQuery && initialQuery.trim()) {
        handleSearch(initialQuery.trim());
      } else {
        UI.setView('landing');
      }
    } catch (_) {
      UI.setView('landing');
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    handleSearch,
    goToLanding
  };
})();
