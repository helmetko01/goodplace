/**
 * GoodPlace DOM 렌더링 및 인터랙션 UI 모듈
 * 랜딩 페이지, 실시간 로딩 진행 상태, 1인칭 여행 블로그 본문,
 * 사진 라이트박스, 스크랩북, 토스트 알림을 안전하게 렌더링합니다.
 */
window.GoodPlace = window.GoodPlace || {};

window.GoodPlace.UI = (function () {
  'use strict';

  const { POPULAR_DESTINATIONS, QUICK_CHIPS } = window.GoodPlace.Config;
  const ImageSearch = window.GoodPlace.ImageSearch;

  /** 현재 라이트박스 사진 배열 및 인덱스 */
  let lightboxItems = [];
  let lightboxIndex = 0;

  /**
   * XSS 방지를 위한 HTML 이스케이프
   * @param {string} str 원본 문자열
   * @returns {string}
   */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * 속성용 안전한 URL 검증 (http/https/data:image 만 허용)
   * @param {string} url URL 문자열
   * @returns {string}
   */
  function safeUrl(url) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) {
      return escapeHtml(trimmed);
    }
    return '';
  }

  /**
   * 이미지 로드 오류 시 자동으로 안전한 SVG 플레이스홀더로 대체합니다.
   * @param {HTMLImageElement} imgEl 이미지 엘리먼트
   * @param {string} label 표시 라벨
   */
  function attachImageFallback(imgEl, label) {
    if (!imgEl) return;
    imgEl.addEventListener(
      'error',
      () => {
        if (imgEl.dataset.fallbackApplied === '1') return;
        imgEl.dataset.fallbackApplied = '1';
        imgEl.src = ImageSearch.buildFallbackSvgDataUri(label);
      },
      { once: true }
    );
  }

  /**
   * 랜딩 페이지의 추천 칩과 인기 여행지 6선 카드를 렌더링합니다.
   * @param {Function} onSelectDestination 여행지 선택 콜백
   */
  function renderLandingDiscovery(onSelectDestination) {
    const chipsContainer = document.getElementById('quickChips');
    if (chipsContainer) {
      chipsContainer.innerHTML = QUICK_CHIPS.map(
        (name) =>
          `<button type="button" class="chip-btn" data-destination="${escapeHtml(name)}">${escapeHtml(name)}</button>`
      ).join('');
      chipsContainer.querySelectorAll('.chip-btn').forEach((btn) => {
        btn.addEventListener('click', () => onSelectDestination(btn.dataset.destination));
      });
    }

    const cardsContainer = document.getElementById('popularGrid');
    if (cardsContainer) {
      cardsContainer.innerHTML = POPULAR_DESTINATIONS.map(
        (dest, i) => `
        <article class="dest-card dest-card--tone-${(i % 6) + 1}" tabindex="0" role="button" data-destination="${escapeHtml(dest.query)}" aria-label="${escapeHtml(dest.name)} 여행 블로그 보기">
          <div class="dest-card__top">
            <span class="dest-card__tag">${escapeHtml(dest.tag)}</span>
            <span class="dest-card__emoji" aria-hidden="true">${escapeHtml(dest.emoji)}</span>
          </div>
          <div class="dest-card__body">
            <h3 class="dest-card__title">${escapeHtml(dest.name)}</h3>
            <p class="dest-card__subtitle">${escapeHtml(dest.subtitle)}</p>
          </div>
          <div class="dest-card__footer">
            <span>인기 명소 5곳 여행기 보기</span>
            <span aria-hidden="true">→</span>
          </div>
        </article>`
      ).join('');

      cardsContainer.querySelectorAll('.dest-card').forEach((card) => {
        const trigger = () => onSelectDestination(card.dataset.destination);
        card.addEventListener('click', trigger);
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            trigger();
          }
        });
      });
    }
  }

  /**
   * 최근 검색 기록 칩 영역을 업데이트합니다.
   * @param {Array<string>} recentList 최근 검색어 목록
   * @param {Function} onSelect 여행지 선택 콜백
   * @param {Function} onClear 전체 삭제 콜백
   */
  function renderRecentSearches(recentList, onSelect, onClear) {
    const wrapper = document.getElementById('recentSearchesSection');
    const listEl = document.getElementById('recentSearchesList');
    if (!wrapper || !listEl) return;

    if (!recentList || recentList.length === 0) {
      wrapper.hidden = true;
      return;
    }

    wrapper.hidden = false;
    listEl.innerHTML =
      recentList
        .map(
          (term) =>
            `<button type="button" class="recent-chip" data-destination="${escapeHtml(term)}">🕒 ${escapeHtml(term)}</button>`
        )
        .join('') +
      `<button type="button" class="recent-clear-btn" id="clearRecentBtn">기록 지우기</button>`;

    listEl.querySelectorAll('.recent-chip').forEach((btn) => {
      btn.addEventListener('click', () => onSelect(btn.dataset.destination));
    });
    const clearBtn = document.getElementById('clearRecentBtn');
    if (clearBtn) clearBtn.addEventListener('click', onClear);
  }

  /**
   * 화면 모드 전환 (landing | loading | blog | error)
   * @param {'landing'|'loading'|'blog'|'error'} viewName
   */
  function setView(viewName) {
    const landing = document.getElementById('landingView');
    const loading = document.getElementById('loadingView');
    const blog = document.getElementById('blogView');
    const error = document.getElementById('errorView');
    const headerSearch = document.getElementById('headerSearchForm');

    if (landing) landing.hidden = viewName !== 'landing';
    if (loading) loading.hidden = viewName !== 'loading';
    if (blog) blog.hidden = viewName !== 'blog';
    if (error) error.hidden = viewName !== 'error';
    if (headerSearch) headerSearch.hidden = viewName === 'landing';
  }

  /**
   * 실시간 웹 검색 로딩 상태 문구를 갱신합니다.
   * @param {string} query 검색 여행지
   * @param {string} stepMessage 현재 단계 안내 메시지
   */
  function updateLoadingStatus(query, stepMessage) {
    const titleEl = document.getElementById('loadingTitle');
    const statusEl = document.getElementById('loadingStatus');
    if (titleEl) titleEl.textContent = `'${query}' 여행 블로그를 작성하고 있어요`;
    if (statusEl) statusEl.textContent = stepMessage;
  }

  /**
   * 오류 화면을 표시합니다.
   * @param {string} message 오류 안내 메시지
   * @param {Function} onRetry 재시도/홈 이동 콜백
   */
  function renderError(message, onRetry) {
    setView('error');
    const msgEl = document.getElementById('errorMessage');
    const retryBtn = document.getElementById('errorHomeBtn');
    if (msgEl) msgEl.textContent = message;
    if (retryBtn) {
      retryBtn.onclick = onRetry;
    }
  }

  /**
   * 완성된 1인칭 여행 블로그 포스트를 화면에 렌더링합니다.
   * @param {Object} post BlogWriter.composeBlogPost 결과
   * @param {Object} handlers 버튼 이벤트 핸들러 모음
   */
  function renderBlogPost(post, handlers) {
    const container = document.getElementById('blogView');
    if (!container) return;

    // 라이트박스 사진 목록 구성 (히어로 + 5곳 명소 + 사진첩)
    lightboxItems = [];
    const registerPhoto = (photo, label) => {
      const idx = lightboxItems.length;
      lightboxItems.push({
        url: photo.originalUrl || photo.url,
        caption: photo.caption || label,
        credit: photo.credit || 'Wikimedia Commons',
        license: photo.license || '',
        sourceUrl: photo.sourceUrl || ''
      });
      return idx;
    };

    const heroLightboxIdx = registerPhoto(post.heroPhoto, `${post.destinationName} 대표 풍경`);
    const chapterLightboxMap = post.chapters.map((ch) => registerPhoto(ch.photo, ch.title));
    const galleryLightboxMap = post.gallery.map((g, i) => registerPhoto(g, `${post.destinationName} 여행 사진 ${i + 1}`));

    const bookmarkBtnText = handlers.isBookmarked ? '★ 스크랩 완료' : '☆ 여행기 스크랩';

    container.innerHTML = `
      <article class="blog-article">
        <!-- 1. 에디토리얼 풀블리드 히어로 배너 -->
        <header class="blog-hero">
          <div class="blog-hero__media">
            <img
              src="${safeUrl(post.heroPhoto.url)}"
              alt="${escapeHtml(post.destinationName)} 대표 풍경"
              class="blog-hero__img"
              data-fallback-label="${escapeHtml(post.destinationName)}"
              data-lightbox-index="${heroLightboxIdx}"
            />
            <div class="blog-hero__scrim"></div>
          </div>

          <div class="blog-hero__content container">
            <div class="blog-hero__badges">
              <span class="badge badge--accent">LIVE WEB SEARCH</span>
              <span class="badge badge--glass">대중 인기 TOP ${post.spotCount}</span>
              <span class="badge badge--glass">읽기 약 ${post.readingMinutes}분</span>
            </div>
            <h1 class="blog-hero__title">${escapeHtml(post.headline)}</h1>
            <p class="blog-hero__subtitle">${escapeHtml(post.subheadline)}</p>
            <div class="blog-hero__meta">
              <span>✍️ GoodPlace 여행 에디터</span>
              <span>📅 ${escapeHtml(post.dateLabel)}</span>
              <span>📍 ${escapeHtml(post.destinationName)}</span>
              <button type="button" class="hero-photo-zoom" data-lightbox-index="${heroLightboxIdx}">🔍 대표 사진 크게 보기</button>
            </div>
          </div>
        </header>

        <!-- 2. 상단 액션 바 -->
        <div class="blog-toolbar container">
          <div class="blog-toolbar__left">
            <button type="button" class="btn btn--ghost" id="backToLandingBtn">← 다른 여행지 검색</button>
          </div>
          <div class="blog-toolbar__right">
            <button type="button" class="btn ${handlers.isBookmarked ? 'btn--primary' : 'btn--outline'}" id="bookmarkPostBtn">${bookmarkBtnText}</button>
            <button type="button" class="btn btn--outline" id="sharePostBtn">🔗 링크 복사</button>
            <button type="button" class="btn btn--outline" id="exportMdBtn">⬇️ Markdown 저장</button>
            <button type="button" class="btn btn--outline" id="printPostBtn">🖨️ 인쇄/PDF</button>
          </div>
        </div>

        <!-- 3. 여행 프롤로그 -->
        <section class="blog-section blog-prologue container--narrow" aria-labelledby="prologueHeading">
          <p class="section-eyebrow">PROLOGUE</p>
          <h2 id="prologueHeading" class="section-heading">${escapeHtml(post.destinationName)}, 설렘을 안고 떠난 기록</h2>
          <div class="prose prose--dropcap">
            ${post.prologue.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
          </div>
          <div class="source-inline">
            <span>📚 여행지 기본 정보 출처:</span>
            <a href="${safeUrl(post.wikiUrl)}" target="_blank" rel="noopener noreferrer">Wikipedia '${escapeHtml(post.wikiTitle)}' 문서 보기 ↗</a>
          </div>
        </section>

        <!-- 4. 한눈에 보는 5곳 코스 네비게이션 -->
        <section class="blog-section blog-course container" aria-labelledby="courseHeading">
          <div class="section-header-center">
            <p class="section-eyebrow">CURATED ROUTE</p>
            <h2 id="courseHeading" class="section-heading">한눈에 보는 ${escapeHtml(post.destinationName)} 인기 명소 ${post.spotCount}곳</h2>
            <p class="section-desc">카드를 클릭하면 해당 명소의 생생한 여행기로 바로 이동합니다.</p>
          </div>
          <div class="course-grid">
            ${post.chapters
              .map(
                (ch) => `
              <a href="#${escapeHtml(ch.id)}" class="course-card">
                <div class="course-card__thumb">
                  <img
                    src="${safeUrl(ch.photo.thumbUrl || ch.photo.url)}"
                    alt="${escapeHtml(ch.title)}"
                    loading="lazy"
                    data-fallback-label="${escapeHtml(ch.title)}"
                  />
                  <span class="course-card__num">${escapeHtml(ch.stopNumber)}</span>
                </div>
                <div class="course-card__body">
                  <span class="course-card__cat">${escapeHtml(ch.category.icon)} ${escapeHtml(ch.category.label)}</span>
                  <h3 class="course-card__title">${escapeHtml(ch.title)}</h3>
                  <span class="course-card__pop">${escapeHtml(ch.popularityLabel)}</span>
                </div>
              </a>`
              )
              .join('')}
          </div>
        </section>

        <!-- 5. 5개 명소 1인칭 여행 챕터 -->
        <section class="blog-chapters container" aria-label="추천 명소 5곳 여행기">
          ${post.chapters
            .map((ch, idx) => {
              const lbIdx = chapterLightboxMap[idx];
              return `
              <article class="spot-chapter" id="${escapeHtml(ch.id)}">
                <div class="spot-chapter__header container--narrow">
                  <div class="spot-chapter__eyebrow-row">
                    <span class="spot-step-pill">STOP ${escapeHtml(ch.stopNumber)}</span>
                    <span class="spot-meta-tag">${escapeHtml(ch.category.icon)} ${escapeHtml(ch.category.label)}</span>
                    <span class="spot-meta-tag spot-meta-tag--teal">🔥 ${escapeHtml(ch.popularityLabel)}</span>
                  </div>
                  <h2 class="spot-chapter__title">${escapeHtml(ch.title)}</h2>
                  <p class="spot-chapter__time">${escapeHtml(ch.timeLabel)} · ${escapeHtml(ch.distanceLabel)}</p>
                </div>

                <figure class="spot-figure container--wide">
                  <div class="spot-figure__frame" role="button" tabindex="0" data-lightbox-index="${lbIdx}" aria-label="${escapeHtml(ch.title)} 사진 크게 보기">
                    <img
                      src="${safeUrl(ch.photo.url)}"
                      alt="${escapeHtml(ch.title)} 풍경 사진"
                      loading="lazy"
                      data-fallback-label="${escapeHtml(ch.title)}"
                    />
                    <span class="spot-figure__zoom-badge">🔍 확대 보기</span>
                  </div>
                  <figcaption class="spot-figure__caption">
                    <span>📷 ${escapeHtml(ch.photo.caption || ch.title)}</span>
                    <span class="spot-figure__credit">
                      출처: ${escapeHtml(ch.photo.credit || 'Wikimedia Commons')}
                      ${ch.photo.sourceUrl ? `· <a href="${safeUrl(ch.photo.sourceUrl)}" target="_blank" rel="noopener noreferrer">원본 보기 ↗</a>` : ''}
                    </span>
                  </figcaption>
                </figure>

                <div class="spot-chapter__body container--narrow">
                  <div class="prose">
                    ${ch.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
                  </div>

                  <blockquote class="traveler-quote">
                    ${escapeHtml(ch.travelerQuote)}
                  </blockquote>

                  <aside class="traveler-tip-box" aria-label="${escapeHtml(ch.title)} 여행자 실전 팁">
                    <h3 class="traveler-tip-box__title">🧭 여행자 실전 팁</h3>
                    <p class="traveler-tip-box__text">${escapeHtml(ch.tipText)}</p>
                    <div class="traveler-tip-box__grid">
                      <div class="tip-kv">
                        <span class="tip-kv__label">추천 체류 시간</span>
                        <span class="tip-kv__val">${escapeHtml(ch.stayDuration)}</span>
                      </div>
                      <div class="tip-kv">
                        <span class="tip-kv__label">위치 및 지도</span>
                        <span class="tip-kv__links">
                          <a href="${safeUrl(ch.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Google 지도 ↗</a>
                          <a href="${safeUrl(ch.naverMapUrl)}" target="_blank" rel="noopener noreferrer">네이버 지도 ↗</a>
                        </span>
                      </div>
                      <div class="tip-kv">
                        <span class="tip-kv__label">더 알아보기</span>
                        <span class="tip-kv__links">
                          <a href="${safeUrl(ch.wikiUrl)}" target="_blank" rel="noopener noreferrer">백과사전 정보 ↗</a>
                        </span>
                      </div>
                    </div>
                  </aside>
                </div>
              </article>`;
            })
            .join('')}
        </section>

        <!-- 6. 여행지 웹 검색 사진첩 갤러리 -->
        ${
          post.gallery && post.gallery.length > 0
            ? `
        <section class="blog-section blog-gallery container" aria-labelledby="galleryHeading">
          <div class="section-header-center">
            <p class="section-eyebrow">PHOTO ARCHIVE</p>
            <h2 id="galleryHeading" class="section-heading">${escapeHtml(post.destinationName)} 여행 사진첩</h2>
            <p class="section-desc">실시간 웹 검색으로 수집한 ${escapeHtml(post.destinationName)}의 생생한 풍경 사진입니다. 클릭하면 크게 볼 수 있습니다.</p>
          </div>
          <div class="gallery-grid">
            ${post.gallery
              .map(
                (photo, i) => `
              <figure class="gallery-item" role="button" tabindex="0" data-lightbox-index="${galleryLightboxMap[i]}" aria-label="${escapeHtml(photo.caption || post.destinationName)} 크게 보기">
                <img
                  src="${safeUrl(photo.thumbUrl || photo.url)}"
                  alt="${escapeHtml(photo.caption || post.destinationName)}"
                  loading="lazy"
                  data-fallback-label="${escapeHtml(post.destinationName)}"
                />
                <figcaption class="gallery-item__caption">${escapeHtml(photo.caption || post.destinationName)}</figcaption>
              </figure>`
              )
              .join('')}
          </div>
        </section>`
            : ''
        }

        <!-- 7. 에필로그 & 다음 여행지 검색 CTA -->
        <section class="blog-section blog-epilogue container--narrow" aria-labelledby="epilogueHeading">
          <div class="epilogue-card">
            <p class="section-eyebrow">EPILOGUE</p>
            <h2 id="epilogueHeading" class="section-heading">${escapeHtml(post.epilogue.title)}</h2>
            <p class="epilogue-card__summary">${escapeHtml(post.epilogue.summary)}</p>
            <ul class="epilogue-list">
              ${post.epilogue.highlights.map((item) => `<li>✅ ${escapeHtml(item)}</li>`).join('')}
            </ul>
            <div class="epilogue-packing">
              <strong>🎒 출발 전 체크 팁:</strong> ${escapeHtml(post.epilogue.packingTip)}
            </div>
          </div>

          <div class="next-trip-cta">
            <h3>다음에는 어디로 떠나볼까요?</h3>
            <p>다른 도시나 여행지를 입력하면 즉시 새로운 5곳 여행 블로그를 만들어 드립니다.</p>
            <form class="inline-search-form" id="epilogueSearchForm">
              <input type="text" id="epilogueSearchInput" placeholder="예: 부산, 경주, 여수, 교토, 파리..." aria-label="다음 여행지 입력" required />
              <button type="submit" class="btn btn--primary">여행기 만들기</button>
            </form>
          </div>
        </section>
      </article>
    `;

    // 모든 이미지에 폴백 핸들러 연결
    container.querySelectorAll('img[data-fallback-label]').forEach((img) => {
      attachImageFallback(img, img.dataset.fallbackLabel);
    });

    // 라이트박스 트리거 연결
    container.querySelectorAll('[data-lightbox-index]').forEach((el) => {
      const open = () => openLightbox(parseInt(el.dataset.lightboxIndex, 10));
      el.addEventListener('click', open);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });

    // 툴바 버튼 바인딩
    const backBtn = document.getElementById('backToLandingBtn');
    if (backBtn) backBtn.addEventListener('click', handlers.onBackToLanding);

    const bookmarkBtn = document.getElementById('bookmarkPostBtn');
    if (bookmarkBtn) {
      bookmarkBtn.addEventListener('click', () => {
        const nowSaved = handlers.onToggleBookmark(post);
        bookmarkBtn.textContent = nowSaved ? '★ 스크랩 완료' : '☆ 여행기 스크랩';
        bookmarkBtn.classList.toggle('btn--primary', nowSaved);
        bookmarkBtn.classList.toggle('btn--outline', !nowSaved);
      });
    }

    const shareBtn = document.getElementById('sharePostBtn');
    if (shareBtn) shareBtn.addEventListener('click', () => handlers.onShare(post));

    const exportBtn = document.getElementById('exportMdBtn');
    if (exportBtn) exportBtn.addEventListener('click', () => handlers.onExportMarkdown(post));

    const printBtn = document.getElementById('printPostBtn');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    const epilogueForm = document.getElementById('epilogueSearchForm');
    if (epilogueForm) {
      epilogueForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('epilogueSearchInput');
        if (input && input.value.trim()) {
          handlers.onNewSearch(input.value.trim());
        }
      });
    }

    setView('blog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /**
   * 스크랩북(저장된 여행기) 모달 목록을 렌더링합니다.
   * @param {Array<Object>} bookmarks 저장된 여행기 목록
   * @param {Function} onOpen 여행기 열기 콜백
   * @param {Function} onDelete 삭제 콜백
   */
  function renderBookmarksModal(bookmarks, onOpen, onDelete) {
    const countBadge = document.getElementById('bookmarkCount');
    if (countBadge) {
      countBadge.textContent = String(bookmarks.length);
      countBadge.hidden = bookmarks.length === 0;
    }

    const listEl = document.getElementById('bookmarksList');
    if (!listEl) return;

    if (bookmarks.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <p>아직 스크랩한 여행 블로그가 없습니다.</p>
          <span>마음에 드는 여행지를 검색한 뒤 ‘☆ 여행기 스크랩’을 눌러 보관해 보세요.</span>
        </div>`;
      return;
    }

    listEl.innerHTML = bookmarks
      .map(
        (item) => `
      <div class="bookmark-item">
        <div class="bookmark-item__thumb">
          <img src="${safeUrl(item.heroUrl)}" alt="${escapeHtml(item.destinationName)}" data-fallback-label="${escapeHtml(item.destinationName)}" />
        </div>
        <div class="bookmark-item__info">
          <h4>${escapeHtml(item.destinationName)}</h4>
          <p>${escapeHtml(item.spotTitles.join(' · '))}</p>
          <span class="bookmark-item__date">${escapeHtml(item.dateLabel)}</span>
        </div>
        <div class="bookmark-item__actions">
          <button type="button" class="btn btn--primary btn--sm" data-open-query="${escapeHtml(item.query)}">보기</button>
          <button type="button" class="btn btn--ghost btn--sm" data-delete-query="${escapeHtml(item.query)}" aria-label="${escapeHtml(item.destinationName)} 삭제">삭제</button>
        </div>
      </div>`
      )
      .join('');

    listEl.querySelectorAll('img[data-fallback-label]').forEach((img) => {
      attachImageFallback(img, img.dataset.fallbackLabel);
    });

    listEl.querySelectorAll('[data-open-query]').forEach((btn) => {
      btn.addEventListener('click', () => onOpen(btn.dataset.openQuery));
    });
    listEl.querySelectorAll('[data-delete-query]').forEach((btn) => {
      btn.addEventListener('click', () => onDelete(btn.dataset.deleteQuery));
    });
  }

  /**
   * 사진 라이트박스 모달 열기
   * @param {number} index 사진 인덱스
   */
  function openLightbox(index) {
    if (!lightboxItems.length) return;
    lightboxIndex = ((index % lightboxItems.length) + lightboxItems.length) % lightboxItems.length;
    const modal = document.getElementById('lightboxModal');
    if (!modal) return;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    updateLightboxView();
  }

  /** 라이트박스 현재 사진 갱신 */
  function updateLightboxView() {
    const item = lightboxItems[lightboxIndex];
    if (!item) return;
    const img = document.getElementById('lightboxImg');
    const caption = document.getElementById('lightboxCaption');
    const credit = document.getElementById('lightboxCredit');
    const counter = document.getElementById('lightboxCounter');

    if (img) {
      img.src = item.url;
      img.alt = item.caption || '여행 사진';
    }
    if (caption) caption.textContent = item.caption || '';
    if (credit) {
      credit.innerHTML = item.sourceUrl
        ? `출처: ${escapeHtml(item.credit)} (${escapeHtml(item.license || 'CC')}) · <a href="${safeUrl(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">Wikimedia 원본 ↗</a>`
        : `출처: ${escapeHtml(item.credit)}`;
    }
    if (counter) counter.textContent = `${lightboxIndex + 1} / ${lightboxItems.length}`;
  }

  /** 라이트박스 닫기 */
  function closeLightbox() {
    const modal = document.getElementById('lightboxModal');
    if (modal) modal.hidden = true;
    document.body.style.overflow = '';
  }

  /** 라이트박스 이전/다음 이동 */
  function stepLightbox(delta) {
    if (!lightboxItems.length) return;
    lightboxIndex = (lightboxIndex + delta + lightboxItems.length) % lightboxItems.length;
    updateLightboxView();
  }

  /**
   * 화면 하단 토스트 알림을 표시합니다.
   * @param {string} message 알림 메시지
   */
  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('toastNotification');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2800);
  }

  return {
    renderLandingDiscovery,
    renderRecentSearches,
    setView,
    updateLoadingStatus,
    renderError,
    renderBlogPost,
    renderBookmarksModal,
    openLightbox,
    closeLightbox,
    stepLightbox,
    showToast
  };
})();
