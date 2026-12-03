/**
 * GoodPlace 실시간 웹 사진 검색 및 큐레이션 서비스
 * Wikipedia PageImages 및 Wikimedia Commons API를 통해 여행지/명소에 맞는 실제 고화질 사진을 검색합니다.
 */
window.GoodPlace = window.GoodPlace || {};

window.GoodPlace.ImageSearch = (function () {
  'use strict';

  const { API, NON_PHOTO_REGEX } = window.GoodPlace.Config;

  /**
   * 타임아웃이 적용된 JSON fetch 유틸리티
   * @param {string} url 요청 URL
   * @param {number} [timeoutMs] 제한 시간(ms)
   * @returns {Promise<Object>} JSON 응답 객체
   */
  async function fetchJson(url, timeoutMs = API.TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * HTML 태그를 제거해 순수 텍스트로 정리합니다.
   * @param {string} html 원본 문자열
   * @returns {string} 정제된 텍스트
   */
  function stripHtml(html) {
    if (!html) return '';
    return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /**
   * URL이나 파일명이 실제 사진인지(지도/국기/로고/SVG 제외) 검증합니다.
   * @param {string} urlOrTitle 이미지 URL 또는 파일명
   * @param {string} [mime] MIME 타입
   * @param {number} [width] 가로 픽셀
   * @param {number} [height] 세로 픽셀
   * @returns {boolean} 유효한 여행 사진 여부
   */
  function isValidPhoto(urlOrTitle, mime, width, height) {
    if (!urlOrTitle) return false;
    const lower = String(urlOrTitle).toLowerCase();

    if (mime && !/^image\/(jpeg|jpg|png|webp)$/i.test(mime)) {
      return false;
    }
    if (/\.(svg|pdf|tif|tiff|gif|ogg|ogv|webm|djvu)(\?|$)/i.test(lower)) {
      return false;
    }
    if (NON_PHOTO_REGEX.test(decodeURIComponentSafe(lower))) {
      return false;
    }
    if (width && height) {
      if (width < 360 || height < 220) return false;
      const ratio = width / height;
      if (ratio > 3.2 || ratio < 0.45) return false;
    }
    return true;
  }

  /**
   * URI 디코딩 실패 시 원문을 반환하는 안전 함수
   * @param {string} text 디코딩 대상 문자열
   * @returns {string}
   */
  function decodeURIComponentSafe(text) {
    try {
      return decodeURIComponent(text);
    } catch (_) {
      return text;
    }
  }

  /**
   * 영어 Wikipedia 문서에서 고화질 대표 사진을 조회합니다.
   * @param {string} enTitle 영어 Wikipedia 문서 제목
   * @returns {Promise<Object|null>} 사진 정보 객체 또는 null
   */
  async function fetchEnWikiPageImage(enTitle) {
    if (!enTitle) return null;
    const params = new URLSearchParams({
      action: 'query',
      origin: '*',
      format: 'json',
      redirects: '1',
      titles: enTitle,
      prop: 'pageimages|info',
      pithumbsize: '1200',
      inprop: 'url'
    });
    try {
      const data = await fetchJson(`${API.EN_WIKI}?${params.toString()}`);
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      const page = pages[0];
      if (!page || page.missing !== undefined || !page.thumbnail?.source) return null;

      const fileName = page.pageimage || page.thumbnail.source;
      if (!isValidPhoto(fileName, null, page.thumbnail.width, page.thumbnail.height)) {
        return null;
      }
      return {
        url: page.thumbnail.source,
        thumbUrl: page.thumbnail.source,
        width: page.thumbnail.width,
        height: page.thumbnail.height,
        title: page.title,
        credit: 'Wikimedia Commons / Wikipedia',
        license: 'CC / Public Domain',
        sourceUrl: page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`
      };
    } catch (_) {
      return null;
    }
  }

  /**
   * Wikimedia Commons에서 키워드에 맞는 실제 여행 사진을 실시간 검색합니다.
   * @param {string} query 검색어
   * @param {number} [limit=8] 최대 반환 장수
   * @param {Array<string>} [requiredTokens] 파일명 또는 설명에 반드시 포함되어야 할 여행지 토큰
   * @returns {Promise<Array<Object>>} 검증된 사진 배열
   */
  async function searchCommonsPhotos(query, limit = 8, requiredTokens = []) {
    if (!query || !query.trim()) return [];

    const fetchCount = Math.min(30, Math.max(limit * 4, 16));
    const params = new URLSearchParams({
      action: 'query',
      origin: '*',
      format: 'json',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${query} filetype:bitmap`,
      gsrlimit: String(fetchCount),
      prop: 'imageinfo',
      iiprop: 'url|mime|size|extmetadata',
      iiurlwidth: '1200'
    });

    const normalizedTokens = (requiredTokens || [])
      .map((t) => String(t || '').trim().toLowerCase())
      .filter((t) => t.length >= 2);

    try {
      const data = await fetchJson(`${API.COMMONS}?${params.toString()}`);
      const rawPages = data?.query?.pages ? Object.values(data.query.pages) : [];
      rawPages.sort((a, b) => (a.index || 999) - (b.index || 999));

      const results = [];
      const seenUrls = new Set();

      for (const page of rawPages) {
        const info = page.imageinfo?.[0];
        if (!info) continue;

        const displayUrl = info.thumburl || info.url;
        if (!displayUrl || seenUrls.has(displayUrl)) continue;

        const fileTitle = page.title || '';
        const meta = info.extmetadata || {};
        const description = stripHtml(meta.ImageDescription?.value || '');
        const categories = stripHtml(meta.Categories?.value || '');

        if (!isValidPhoto(fileTitle, info.mime, info.width, info.height)) continue;
        if (NON_PHOTO_REGEX.test(description) && /map|flag|locator|diagram/i.test(description)) continue;

        // 여행지/명소 연관 토큰이 지정된 경우 파일명·설명·카테고리에 실제 포함되는 사진만 채택
        if (normalizedTokens.length > 0) {
          const haystack = `${fileTitle} ${description} ${categories}`.toLowerCase();
          const matched = normalizedTokens.some((tok) => haystack.includes(tok));
          if (!matched) continue;
        }

        seenUrls.add(displayUrl);
        const artist = stripHtml(meta.Artist?.value || '') || 'Wikimedia Commons 기여자';
        const license = stripHtml(meta.LicenseShortName?.value || '') || 'CC 라이선스';

        results.push({
          url: displayUrl,
          thumbUrl: displayUrl,
          originalUrl: info.url || displayUrl,
          width: info.thumbwidth || info.width,
          height: info.thumbheight || info.height,
          caption: cleanFileCaption(fileTitle, description, query),
          credit: artist.length > 48 ? `${artist.slice(0, 48)}...` : artist,
          license,
          sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(fileTitle)}`
        });

        if (results.length >= limit) break;
      }

      return results;
    } catch (_) {
      return [];
    }
  }

  /**
   * 파일명과 설명에서 자연스러운 사진 캡션을 추출합니다.
   * @param {string} fileTitle Commons 파일 제목
   * @param {string} description 메타데이터 설명
   * @param {string} fallbackLabel 기본 라벨
   * @returns {string}
   */
  function cleanFileCaption(fileTitle, description, fallbackLabel) {
    if (description && description.length >= 8 && description.length <= 90) {
      return description;
    }
    const base = String(fileTitle || '')
      .replace(/^File:/i, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    if (base && base.length <= 70 && !/^(IMG|DSC|PXL|DSCN|DJI)\s*\d+/i.test(base)) {
      return base;
    }
    const cleanFallback = String(fallbackLabel || '')
      .replace(/intitle:/gi, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/["']/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return `${cleanFallback || '여행지'} 풍경`;
  }

  /**
   * 개별 명소 객체에 최적의 실제 웹 사진을 매칭합니다.
   * 1순위: 한국어 위키 대표 사진 -> 2순위: 영어 위키 대표 사진 -> 3순위: Wikimedia Commons 검색
   * @param {Object} spot 명소 객체
   * @param {string} destName 여행지 이름
   * @param {string} [destEnName] 여행지 영문 이름
   * @returns {Promise<Object>} 사진이 보강된 명소 객체
   */
  async function enrichSpotPhoto(spot, destName, destEnName) {
    // 1순위: 기존 확보된 대표 사진 검증
    if (spot.photo?.url && isValidPhoto(spot.photo.fileName || spot.photo.url, null, spot.photo.width, spot.photo.height)) {
      return spot;
    }

    // 2순위: 영어 Wikipedia 교차 조회
    if (spot.enTitle) {
      const enPhoto = await fetchEnWikiPageImage(spot.enTitle);
      if (enPhoto) {
        return { ...spot, photo: enPhoto };
      }
    }

    // 3순위: Wikimedia Commons 키워드 검색 (영문 제목 -> 한국어 명소명 -> 여행지+명소명 순)
    const searchQueries = [];
    if (spot.enTitle) searchQueries.push(spot.enTitle);
    searchQueries.push(spot.title);
    if (destName && !spot.title.includes(destName)) {
      searchQueries.push(`${destName} ${spot.title}`);
    }
    if (destEnName && spot.enTitle && !spot.enTitle.includes(destEnName)) {
      searchQueries.push(`${destEnName} ${spot.enTitle}`);
    }

    for (const q of searchQueries) {
      const photos = await searchCommonsPhotos(q, 2);
      if (photos.length > 0) {
        return { ...spot, photo: photos[0] };
      }
    }

    // 4순위: 여행지 대표 사진 풀에서 폴백 (추후 호출자에서 갤러리 이미지와 중복 없이 할당 가능)
    return { ...spot, photo: null };
  }

  /**
   * 여행지 전체를 대표하는 히어로 이미지와 여행 사진첩(6~8장)을 웹 검색으로 수집합니다.
   * @param {string} destName 한국어 여행지명
   * @param {string} [destEnName] 영문 여행지명
   * @param {Object|null} [primaryPhoto] 여행지 위키 기본 대표 사진
   * @returns {Promise<{heroPhoto: Object, gallery: Array<Object>}>}
   */
  async function fetchDestinationGallery(destName, destEnName, primaryPhoto) {
    const cleanEn = String(destEnName || '')
      .replace(/\s*\([^)]*\)\s*/g, '')
      .replace(/\s+(Province|Prefecture|Island|City|State)$/i, '')
      .trim();
    const cleanKo = String(destName || '')
      .replace(/(특별자치도|특별자치시|특별시|광역시|자치구|자치시|도|시|군|현|주)$/, '')
      .trim();

    const requiredTokens = [destName, cleanKo, destEnName, cleanEn].filter(Boolean);

    const queries = [];
    if (cleanEn) {
      queries.push(`intitle:"${cleanEn}"`);
      queries.push(`"${cleanEn}" (view OR panorama OR street OR sunset OR landscape)`);
    }
    queries.push(`intitle:"${cleanKo || destName}"`);
    queries.push(`"${destName}"`);

    const settled = await Promise.allSettled(
      queries.slice(0, 3).map((q) => searchCommonsPhotos(q, 8, requiredTokens))
    );

    const merged = [];
    const seen = new Set();

    // 기본 위키 대표 사진이 유효하면 최우선 후보로 포함
    let heroPhoto = null;
    if (primaryPhoto?.url && isValidPhoto(primaryPhoto.fileName || primaryPhoto.url, null, primaryPhoto.width, primaryPhoto.height)) {
      heroPhoto = primaryPhoto;
      seen.add(primaryPhoto.url);
    }

    for (const item of settled) {
      if (item.status !== 'fulfilled') continue;
      for (const photo of item.value) {
        if (!seen.has(photo.url)) {
          seen.add(photo.url);
          merged.push(photo);
        }
      }
    }

    // 영문 위키 대표 사진으로 히어로 보강
    if (!heroPhoto && destEnName) {
      const enHero = await fetchEnWikiPageImage(destEnName);
      if (enHero) {
        heroPhoto = enHero;
        seen.add(enHero.url);
      }
    }

    if (!heroPhoto && merged.length > 0) {
      heroPhoto = merged.shift();
    }

    if (!heroPhoto) {
      heroPhoto = {
        url: buildFallbackSvgDataUri(destName),
        thumbUrl: buildFallbackSvgDataUri(destName),
        caption: `${destName} 여행 풍경`,
        credit: 'GoodPlace 기본 일러스트',
        license: 'Built-in',
        sourceUrl: '',
        isFallback: true
      };
    }

    return {
      heroPhoto,
      gallery: merged.slice(0, 8)
    };
  }

  /**
   * 외부 이미지 로드 실패 시 사용할 감성적인 SVG 플레이스홀더 Data URI를 생성합니다.
   * @param {string} label 표시할 장소 이름
   * @returns {string} data:image/svg+xml URI
   */
  function buildFallbackSvgDataUri(label) {
    const safeLabel = String(label || 'GoodPlace').slice(0, 24).replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#2B6E6C"/>
          <stop offset="55%" stop-color="#45697A"/>
          <stop offset="100%" stop-color="#C85A32"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="720" fill="url(#g)"/>
      <circle cx="960" cy="180" r="110" fill="rgba(255,244,224,0.18)"/>
      <path d="M0 540 Q300 410 620 500 T1200 460 L1200 720 L0 720 Z" fill="rgba(20,28,34,0.28)"/>
      <path d="M0 600 Q360 510 740 590 T1200 550 L1200 720 L0 720 Z" fill="rgba(20,28,34,0.42)"/>
      <text x="600" y="340" text-anchor="middle" fill="#FAF8F4" font-family="serif" font-size="52" font-weight="700">${safeLabel}</text>
      <text x="600" y="405" text-anchor="middle" fill="rgba(250,248,244,0.82)" font-family="sans-serif" font-size="24">GOODPLACE TRAVEL JOURNAL</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  return {
    fetchJson,
    isValidPhoto,
    fetchEnWikiPageImage,
    searchCommonsPhotos,
    enrichSpotPhoto,
    fetchDestinationGallery,
    buildFallbackSvgDataUri
  };
})();
