/**
 * GoodPlace 실시간 여행지 및 인기 명소 Top 5 웹 검색 서비스
 * 한국어/영어 Wikipedia API, 관광 카테고리, 위치 기반 GeoSearch, OpenStreetMap Nominatim을
 * 병렬 조합해 일반 대중이 가장 사랑하는 명소 5곳을 실시간 탐색합니다.
 */
window.GoodPlace = window.GoodPlace || {};

window.GoodPlace.WebSearch = (function () {
  'use strict';

  const {
    API,
    DESTINATION_ALIASES,
    EXCLUDED_TITLE_REGEX,
    ADMIN_UNIT_REGEX,
    EXCLUDED_CATEGORY_REGEX,
    TOURISM_POSITIVE_REGEX,
    SPOT_CATEGORIES
  } = window.GoodPlace.Config;

  const ImageSearch = window.GoodPlace.ImageSearch;

  /**
   * 여행지명에서 행정 접미사를 제거한 핵심 검색어 추출
   * @param {string} title 원본 여행지 제목
   * @returns {string} 핵심 지역명 (예: '부산광역시' -> '부산')
   */
  function extractBaseName(title) {
    return String(title || '')
      .replace(/\s*\([^)]*\)\s*/g, '')
      .replace(/(특별자치도|특별자치시|특별시|광역시|자치구|자치시|도|시|군|현|주)$/, '')
      .trim() || String(title || '').trim();
  }

  /**
   * 두 좌표 사이의 직선 거리(km) 계산 (Haversine 공식)
   * @param {number} lat1 위도1
   * @param {number} lon1 경도1
   * @param {number} lat2 위도2
   * @param {number} lon2 경도2
   * @returns {number} 거리(km)
   */
  function distanceKm(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * 최근 30일 Wikipedia 페이지뷰 합계 계산
   * @param {Object|undefined} pageviews API pageviews 맵
   * @returns {number} 총 조회수
   */
  function sumPageviews(pageviews) {
    if (!pageviews || typeof pageviews !== 'object') return 0;
    return Object.values(pageviews).reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
  }

  /**
   * 명소 제목과 설명을 바탕으로 여행 카테고리 배지를 분류합니다.
   * @param {string} title 명소명
   * @param {string} extract 요약 설명
   * @returns {{label: string, icon: string}}
   */
  function classifySpot(title, extract) {
    const combined = `${title} ${(extract || '').slice(0, 140)}`;
    for (const cat of SPOT_CATEGORIES) {
      if (cat.regex.test(title)) return { label: cat.label, icon: cat.icon };
    }
    for (const cat of SPOT_CATEGORIES) {
      if (cat.regex.test(combined)) return { label: cat.label, icon: cat.icon };
    }
    return { label: '인기 명소', icon: '📍' };
  }

  /**
   * OpenStreetMap Nominatim으로 좌표 정보를 보강 조회합니다.
   * @param {string} query 여행지명
   * @returns {Promise<{lat: number, lon: number, displayName: string}|null>}
   */
  async function fetchNominatimCoords(query) {
    try {
      const params = new URLSearchParams({
        format: 'json',
        q: query,
        limit: '1',
        'accept-language': 'ko'
      });
      const list = await ImageSearch.fetchJson(`${API.NOMINATIM}?${params.toString()}`, 6000);
      if (Array.isArray(list) && list.length > 0) {
        return {
          lat: parseFloat(list[0].lat),
          lon: parseFloat(list[0].lon),
          displayName: list[0].display_name || query
        };
      }
    } catch (_) {
      // Nominatim 실패 시 Wikipedia 좌표만 사용
    }
    return null;
  }

  /**
   * 1단계: 입력된 여행지의 기본 정보(개요, 영문명, 좌표, 대표 사진)를 웹 검색으로 해석합니다.
   * @param {string} rawInput 사용자 입력 여행지명
   * @returns {Promise<Object>} 정규화된 여행지 정보
   */
  async function resolveDestination(rawInput) {
    const cleaned = String(rawInput || '').trim();
    const mappedTitle = DESTINATION_ALIASES[cleaned] || cleaned;

    const queryKoPage = async (titleOrSearch, isSearch = false) => {
      const params = new URLSearchParams({
        action: 'query',
        origin: '*',
        format: 'json',
        redirects: '1',
        prop: 'extracts|pageimages|coordinates|langlinks|pageprops|info',
        exintro: '1',
        explaintext: '1',
        exchars: '700',
        pithumbsize: '1200',
        lllang: 'en',
        inprop: 'url'
      });
      if (isSearch) {
        params.set('generator', 'search');
        params.set('gsrsearch', titleOrSearch);
        params.set('gsrlimit', '5');
      } else {
        params.set('titles', titleOrSearch);
      }

      const data = await ImageSearch.fetchJson(`${API.KO_WIKI}?${params.toString()}`);
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      if (isSearch) {
        pages.sort((a, b) => (a.index || 99) - (b.index || 99));
      }
      return pages.filter((p) => p && p.missing === undefined);
    };

    const isGoodPlaceArticle = (page) => {
      if (!page) return false;
      if (page.pageprops && page.pageprops.disambiguation !== undefined) return false;
      const text = page.extract || '';
      if (/다음과 같은 뜻|동음이의|가리킨다/.test(text) && text.length < 250) return false;
      if (page.coordinates?.length) return true;
      return /(도시|수도|섬|지역|국가|나라|광역시|특별시|자치도|관광|해안|반도|행정구역|주도|현청|항구|도시권)/.test(text);
    };

    let page = null;
    try {
      const directPages = await queryKoPage(mappedTitle, false);
      if (directPages.length > 0 && isGoodPlaceArticle(directPages[0])) {
        page = directPages[0];
      }
    } catch (_) {}

    if (!page) {
      try {
        const searchPages = await queryKoPage(`"${cleaned}" (도시 OR 지역 OR 관광 OR 섬)`, true);
        page = searchPages.find(isGoodPlaceArticle) || searchPages[0] || null;
      } catch (_) {}
    }

    // 한국어 위키에서 찾지 못한 경우 영어 위키 검색
    let enFallback = null;
    if (!page) {
      try {
        const params = new URLSearchParams({
          action: 'query',
          origin: '*',
          format: 'json',
          redirects: '1',
          generator: 'search',
          gsrsearch: cleaned,
          gsrlimit: '3',
          prop: 'extracts|pageimages|coordinates|info',
          exintro: '1',
          explaintext: '1',
          exchars: '600',
          pithumbsize: '1200',
          inprop: 'url'
        });
        const data = await ImageSearch.fetchJson(`${API.EN_WIKI}?${params.toString()}`);
        const enPages = data?.query?.pages ? Object.values(data.query.pages) : [];
        enPages.sort((a, b) => (a.index || 99) - (b.index || 99));
        enFallback = enPages[0] || null;
      } catch (_) {}
    }

    const title = page?.title || cleaned;
    const baseName = extractBaseName(title);
    const enTitle = page?.langlinks?.[0]?.['*'] || enFallback?.title || '';
    const enBaseName = enTitle ? enTitle.replace(/\s*\([^)]*\)\s*/g, '').replace(/\s+(Province|Prefecture|Island|City|State)$/i, '').trim() : '';

    let coords = page?.coordinates?.[0]
      ? { lat: page.coordinates[0].lat, lon: page.coordinates[0].lon }
      : enFallback?.coordinates?.[0]
        ? { lat: enFallback.coordinates[0].lat, lon: enFallback.coordinates[0].lon }
        : null;

    if (!coords) {
      const nom = await fetchNominatimCoords(cleaned);
      if (nom) coords = { lat: nom.lat, lon: nom.lon };
    }

    const thumb = page?.thumbnail || enFallback?.thumbnail || null;
    const primaryPhoto = thumb
      ? {
          url: thumb.source,
          thumbUrl: thumb.source,
          width: thumb.width,
          height: thumb.height,
          fileName: page?.pageimage || enFallback?.pageimage || thumb.source,
          caption: `${cleaned} 대표 풍경`,
          credit: 'Wikipedia / Wikimedia Commons',
          license: 'CC / Public Domain',
          sourceUrl: page?.fullurl || enFallback?.fullurl || ''
        }
      : null;

    return {
      query: cleaned,
      displayName: cleaned,
      wikiTitle: title,
      baseName,
      enTitle,
      enBaseName,
      extract: page?.extract || enFallback?.extract || `${cleaned}은(는) 다채로운 매력과 명소로 많은 여행자들에게 사랑받는 인기 여행지입니다.`,
      wikiUrl: page?.fullurl || enFallback?.fullurl || `https://ko.wikipedia.org/wiki/${encodeURIComponent(title)}`,
      coords,
      primaryPhoto
    };
  }

  /**
   * 전략 A: 여행지 Wikipedia 문서 내 '관광/명소/볼거리' 섹션의 링크 수집
   * @param {string} wikiTitle 한국어 위키 문서명
   * @returns {Promise<Array<{title: string, source: string, weight: number}>>}
   */
  async function gatherFromTourismSections(wikiTitle) {
    try {
      const secParams = new URLSearchParams({
        action: 'parse',
        origin: '*',
        format: 'json',
        page: wikiTitle,
        prop: 'sections'
      });
      const secData = await ImageSearch.fetchJson(`${API.KO_WIKI}?${secParams.toString()}`);
      const sections = secData?.parse?.sections || [];

      const matching = sections
        .filter((s) => /(관광|명소|볼거리|문화재|자연|유적|해수욕장|주요\s*명소|관광지)/.test(s.line || ''))
        .slice(0, 2);

      // 도입부(섹션 0)에도 대표 랜드마크(예: 제주도 -> 한라산, 성산 일출봉 등)가 직접 링크되므로 함께 수집
      const targetSections = [
        { index: '0', weight: 20, source: 'intro' },
        ...matching.map((s) => ({ index: String(s.index), weight: 30, source: 'section' }))
      ];

      const linkRequests = targetSections.map((sec) => {
        const p = new URLSearchParams({
          action: 'parse',
          origin: '*',
          format: 'json',
          page: wikiTitle,
          section: sec.index,
          prop: 'links'
        });
        return ImageSearch.fetchJson(`${API.KO_WIKI}?${p.toString()}`).then((val) => ({
          weight: sec.weight,
          source: sec.source,
          links: val?.parse?.links || []
        }));
      });

      const results = await Promise.allSettled(linkRequests);
      const candidates = [];
      for (const r of results) {
        if (r.status !== 'fulfilled') continue;
        for (const link of r.value.links) {
          if (link.ns === 0 && link.exists !== undefined && link['*']) {
            candidates.push({ title: link['*'], source: r.value.source, weight: r.value.weight });
          }
        }
      }
      return candidates.slice(0, 60);
    } catch (_) {
      return [];
    }
  }

  /**
   * 전략 B: 한국어 Wikipedia 관광지/명소 카테고리에서 명소 문서 수집
   * @param {Object} dest 여행지 객체
   * @returns {Promise<Array<{title: string, source: string, weight: number}>>}
   */
  async function gatherFromKoCategories(dest) {
    try {
      const searchTerms = [
        `${dest.baseName} 관광지`,
        `${dest.baseName} 명소`
      ];

      const catPromises = searchTerms.map((term) => {
        const p = new URLSearchParams({
          action: 'query',
          origin: '*',
          format: 'json',
          list: 'search',
          srnamespace: '14',
          srsearch: term,
          srlimit: '5'
        });
        return ImageSearch.fetchJson(`${API.KO_WIKI}?${p.toString()}`);
      });

      const settledCats = await Promise.allSettled(catPromises);
      const matchedCategories = new Set();

      for (const res of settledCats) {
        if (res.status !== 'fulfilled') continue;
        const hits = res.value?.query?.search || [];
        for (const hit of hits) {
          const catTitle = hit.title || '';
          if (
            catTitle.includes(dest.baseName) &&
            /(관광|명소|공원|해수욕장|박물관|유적|사찰|문화재)/.test(catTitle) &&
            !/(목록|인물|교통|학교)/.test(catTitle)
          ) {
            matchedCategories.add(catTitle);
          }
        }
      }

      const topCats = Array.from(matchedCategories).slice(0, 3);
      if (topCats.length === 0) return [];

      const memberPromises = topCats.map((cmtitle) => {
        const p = new URLSearchParams({
          action: 'query',
          origin: '*',
          format: 'json',
          list: 'categorymembers',
          cmtitle,
          cmtype: 'page',
          cmlimit: '35'
        });
        return ImageSearch.fetchJson(`${API.KO_WIKI}?${p.toString()}`);
      });

      const settledMembers = await Promise.allSettled(memberPromises);
      const candidates = [];
      for (const res of settledMembers) {
        if (res.status !== 'fulfilled') continue;
        const members = res.value?.query?.categorymembers || [];
        for (const m of members) {
          if (m.ns === 0 && m.title) {
            candidates.push({ title: m.title, source: 'ko_category', weight: 36 });
          }
        }
      }
      return candidates;
    } catch (_) {
      return [];
    }
  }

  /**
   * 전략 C: 영어 Wikipedia 관광지 카테고리에서 대중 인기 명소 발굴 후 한국어 문서로 매핑
   * (해외 유명 도시와 국내 대표 도시 모두 정확도가 매우 높음)
   * @param {Object} dest 여행지 객체
   * @returns {Promise<{koCandidates: Array<Object>, enFallbackCandidates: Array<Object>}>}
   */
  async function gatherFromEnTourismCategory(dest) {
    if (!dest.enBaseName) return { koCandidates: [], enFallbackCandidates: [] };

    try {
      const catParams = new URLSearchParams({
        action: 'query',
        origin: '*',
        format: 'json',
        list: 'search',
        srnamespace: '14',
        srsearch: `intitle:"attractions in ${dest.enBaseName}" OR intitle:"landmarks in ${dest.enBaseName}"`,
        srlimit: '5'
      });
      const catData = await ImageSearch.fetchJson(`${API.EN_WIKI}?${catParams.toString()}`);
      const hits = catData?.query?.search || [];

      const validCats = hits
        .map((h) => h.title)
        .filter((t) => t && t.toLowerCase().includes(dest.enBaseName.toLowerCase()) && !/lists of/i.test(t))
        .slice(0, 2);

      if (validCats.length === 0) return { koCandidates: [], enFallbackCandidates: [] };

      const memberPromises = validCats.map((cmtitle) => {
        const p = new URLSearchParams({
          action: 'query',
          origin: '*',
          format: 'json',
          list: 'categorymembers',
          cmtitle,
          cmtype: 'page',
          cmlimit: '40'
        });
        return ImageSearch.fetchJson(`${API.EN_WIKI}?${p.toString()}`);
      });

      const settled = await Promise.allSettled(memberPromises);
      const enTitles = [];
      const seenEn = new Set();

      for (const r of settled) {
        if (r.status !== 'fulfilled') continue;
        for (const m of r.value?.query?.categorymembers || []) {
          if (m.ns === 0 && m.title && !seenEn.has(m.title) && !/^List of/i.test(m.title)) {
            seenEn.add(m.title);
            enTitles.push(m.title);
          }
        }
      }

      if (enTitles.length === 0) return { koCandidates: [], enFallbackCandidates: [] };

      // 40개 이하로 한 번에 조회수 + 한국어 인터위키 링크 조회
      const detailParams = new URLSearchParams({
        action: 'query',
        origin: '*',
        format: 'json',
        redirects: '1',
        titles: enTitles.slice(0, 45).join('|'),
        prop: 'pageviews|langlinks|pageimages|extracts|coordinates|info',
        lllang: 'ko',
        pvipdays: '30',
        pithumbsize: '1000',
        exintro: '1',
        explaintext: '1',
        exchars: '450',
        inprop: 'url'
      });

      const detailData = await ImageSearch.fetchJson(`${API.EN_WIKI}?${detailParams.toString()}`);
      const pages = detailData?.query?.pages ? Object.values(detailData.query.pages) : [];

      pages.sort((a, b) => sumPageviews(b.pageviews) - sumPageviews(a.pageviews));

      const koCandidates = [];
      const enFallbackCandidates = [];

      for (const p of pages.slice(0, 24)) {
        const enViews = sumPageviews(p.pageviews);
        const koLink = p.langlinks?.[0]?.['*'];
        if (koLink) {
          koCandidates.push({
            title: koLink,
            source: 'en_category',
            weight: 40,
            enViews,
            enTitle: p.title
          });
        } else if (p.extract && p.extract.length > 80) {
          enFallbackCandidates.push({
            title: p.title,
            enTitle: p.title,
            extract: p.extract,
            views: enViews,
            wikiUrl: p.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title)}`,
            coords: p.coordinates?.[0] ? { lat: p.coordinates[0].lat, lon: p.coordinates[0].lon } : null,
            photo: p.thumbnail
              ? {
                  url: p.thumbnail.source,
                  thumbUrl: p.thumbnail.source,
                  width: p.thumbnail.width,
                  height: p.thumbnail.height,
                  fileName: p.pageimage || p.thumbnail.source,
                  caption: p.title,
                  credit: 'Wikipedia / Wikimedia Commons',
                  license: 'CC / Public Domain',
                  sourceUrl: p.fullurl || ''
                }
              : null,
            source: 'en_fallback',
            weight: 30
          });
        }
      }

      return { koCandidates, enFallbackCandidates };
    } catch (_) {
      return { koCandidates: [], enFallbackCandidates: [] };
    }
  }

  /**
   * 전략 D: 좌표 기반 주변 랜드마크 GeoSearch + 한국어 관광 키워드 검색
   * @param {Object} dest 여행지 객체
   * @returns {Promise<Array<{title: string, source: string, weight: number}>>}
   */
  async function gatherFromGeoAndSearch(dest) {
    const requests = [];

    if (dest.coords) {
      const geoParams = new URLSearchParams({
        action: 'query',
        origin: '*',
        format: 'json',
        list: 'geosearch',
        gscoord: `${dest.coords.lat}|${dest.coords.lon}`,
        gsradius: '10000',
        gslimit: '35'
      });
      requests.push(
        ImageSearch.fetchJson(`${API.KO_WIKI}?${geoParams.toString()}`).then((data) =>
          (data?.query?.geosearch || []).map((item) => ({
            title: item.title,
            source: 'geosearch',
            weight: 20
          }))
        )
      );
    }

    const searchQueries = [
      `"${dest.baseName}" (명소 OR 관광지)`,
      `"${dest.baseName}" (해수욕장 OR 폭포 OR 박물관 OR 사찰 OR 공원 OR 마을 OR 전망대 OR 궁전 OR 타워)`
    ];

    for (const q of searchQueries) {
      const p = new URLSearchParams({
        action: 'query',
        origin: '*',
        format: 'json',
        list: 'search',
        srsearch: q,
        srlimit: '15'
      });
      requests.push(
        ImageSearch.fetchJson(`${API.KO_WIKI}?${p.toString()}`).then((data) =>
          (data?.query?.search || []).map((item) => ({
            title: item.title,
            source: 'search',
            weight: 12
          }))
        )
      );
    }

    const settled = await Promise.allSettled(requests);
    const results = [];
    for (const r of settled) {
      if (r.status === 'fulfilled') {
        results.push(...r.value);
      }
    }
    return results;
  }

  /**
   * 후보 명소가 유효한 여행 명소인지 사전 필터링합니다.
   * @param {string} title 문서 제목
   * @param {Object} dest 여행지 객체
   * @returns {boolean}
   */
  function isPlausibleSpotTitle(title, dest) {
    if (!title) return false;
    const norm = title.trim();
    const normDest = dest.wikiTitle.trim();
    const normBase = dest.baseName.trim();

    if (norm === normDest || norm === normBase || norm === dest.query) return false;
    if (norm.length < 2 || norm.length > 42) return false;
    if (/^\d{4}년/.test(norm)) return false;
    if (EXCLUDED_TITLE_REGEX.test(norm)) return false;

    // 행정구역 단위 자체는 제외하되, 유명한 섬/마을/거리는 통과
    if (ADMIN_UNIT_REGEX.test(norm) && !/(섬|마을|공원|유적|해변)/.test(norm)) {
      return false;
    }
    // "~동 (제주시)" 같은 행정동 동음이의어 문서 제외
    if (/동\s*\([^)]+\)$/.test(norm)) {
      return false;
    }
    return true;
  }

  /**
   * 수집된 한국어 후보 제목들의 상세 정보(설명, 사진, 조회수, 좌표, 카테고리)를 일괄 조회합니다.
   * @param {Array<string>} titles 문서 제목 목록
   * @returns {Promise<Array<Object>>} Wikipedia 페이지 객체 목록
   */
  async function fetchKoCandidatesBatch(titles) {
    const chunks = [];
    for (let i = 0; i < titles.length; i += 45) {
      chunks.push(titles.slice(i, i + 45));
    }

    const requests = chunks.map((chunk) => {
      const params = new URLSearchParams({
        action: 'query',
        origin: '*',
        format: 'json',
        redirects: '1',
        titles: chunk.join('|'),
        prop: 'extracts|pageimages|coordinates|pageviews|info|langlinks|categories|pageprops',
        exintro: '1',
        explaintext: '1',
        exchars: '520',
        pithumbsize: '1000',
        inprop: 'url',
        lllang: 'en',
        pvipdays: '30',
        cllimit: '20'
      });
      return ImageSearch.fetchJson(`${API.KO_WIKI}?${params.toString()}`);
    });

    const settled = await Promise.allSettled(requests);
    const pages = [];
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value?.query?.pages) {
        for (const p of Object.values(r.value.query.pages)) {
          if (p && p.missing === undefined) {
            pages.push(p);
          }
        }
      }
    }
    return pages;
  }

  /**
   * 2단계: 여행지의 대중 인기 명소 Top 5를 발굴하고, 각 명소 및 여행지 사진까지 완결하여 반환합니다.
   * @param {string} rawQuery 사용자 입력 여행지명
   * @param {Function} [onProgress] 진행 상태 콜백(stepMessage)
   * @returns {Promise<{destination: Object, spots: Array<Object>, gallery: Array<Object>}>}
   */
  async function searchDestinationAndTop5(rawQuery, onProgress) {
    const notify = (msg) => {
      if (typeof onProgress === 'function') onProgress(msg);
    };

    notify(`'${rawQuery}' 여행지 기본 정보와 위치를 웹에서 찾고 있어요...`);
    const destination = await resolveDestination(rawQuery);

    notify(`'${destination.displayName}'의 대중 인기 명소 후보를 다중 웹 검색으로 수집 중이에요...`);
    const [secRes, koCatRes, enCatRes, geoSearchRes] = await Promise.allSettled([
      gatherFromTourismSections(destination.wikiTitle),
      gatherFromKoCategories(destination),
      gatherFromEnTourismCategory(destination),
      gatherFromGeoAndSearch(destination)
    ]);

    // 후보 통합 및 가중치 합산
    const candidateMap = new Map();
    const addCandidate = (item) => {
      if (!item || !isPlausibleSpotTitle(item.title, destination)) return;
      const existing = candidateMap.get(item.title);
      if (existing) {
        existing.weight += item.weight * 0.7;
        existing.sources.add(item.source);
        if (item.enViews && item.enViews > (existing.enViews || 0)) {
          existing.enViews = item.enViews;
        }
        if (item.enTitle && !existing.enTitle) {
          existing.enTitle = item.enTitle;
        }
      } else {
        candidateMap.set(item.title, {
          title: item.title,
          weight: item.weight,
          sources: new Set([item.source]),
          enViews: item.enViews || 0,
          enTitle: item.enTitle || ''
        });
      }
    };

    if (secRes.status === 'fulfilled') secRes.value.forEach(addCandidate);
    if (koCatRes.status === 'fulfilled') koCatRes.value.forEach(addCandidate);
    const enFallbacks = enCatRes.status === 'fulfilled' ? enCatRes.value.enFallbackCandidates : [];
    if (enCatRes.status === 'fulfilled') enCatRes.value.koCandidates.forEach(addCandidate);
    if (geoSearchRes.status === 'fulfilled') geoSearchRes.value.forEach(addCandidate);

    // 상위 75개 후보에 대해 일괄 상세 메타데이터 조회
    const prioritizedTitles = Array.from(candidateMap.values())
      .sort((a, b) => (b.weight + Math.log10((b.enViews || 0) + 1) * 10) - (a.weight + Math.log10((a.enViews || 0) + 1) * 10))
      .slice(0, 75)
      .map((c) => c.title);

    notify(`수집된 후보 중 대중적 인기도와 사진 품질이 높은 Top 5 명소를 선별하고 있어요...`);
    const detailedPages = prioritizedTitles.length > 0 ? await fetchKoCandidatesBatch(prioritizedTitles) : [];

    const scoredSpots = [];
    const seenPageIds = new Set();

    for (const page of detailedPages) {
      if (seenPageIds.has(page.pageid)) continue;
      seenPageIds.add(page.pageid);

      const title = page.title;
      if (!isPlausibleSpotTitle(title, destination)) continue;
      if (page.pageprops && page.pageprops.disambiguation !== undefined) continue;

      const extract = (page.extract || '').trim();
      if (extract.length < 40) continue;

      const categories = (page.categories || []).map((c) => c.title || '').join(' ');
      if (EXCLUDED_CATEGORY_REGEX.test(categories) && !/(관광|명소|문화재|유산|공원|박물관|해수욕장)/.test(categories)) {
        continue;
      }

      const meta = candidateMap.get(title) || { weight: 10, sources: new Set(['search']), enViews: 0, enTitle: '' };

      // 여행지 연관성 검증 (다른 지역 명소가 섞이는 것을 엄격 차단)
      const isDirectTourismSource =
        meta.sources.has('ko_category') || meta.sources.has('en_category') || meta.sources.has('section');

      const pageCoord = page.coordinates?.[0] ? { lat: page.coordinates[0].lat, lon: page.coordinates[0].lon } : null;
      let dist = null;
      if (destination.coords && pageCoord) {
        dist = distanceKm(destination.coords.lat, destination.coords.lon, pageCoord.lat, pageCoord.lon);
      }

      const mentionsDest =
        extract.includes(destination.baseName) ||
        title.includes(destination.baseName) ||
        categories.includes(destination.baseName);

      if (!isDirectTourismSource) {
        if (dist !== null && dist > 80) continue;
        if (dist === null && !mentionsDest) continue;
      } else if (dist !== null && dist > 160) {
        continue;
      }

      // 대중적 인기도 + 관광 적합도 종합 스코어 산출
      const koViews = sumPageviews(page.pageviews);
      const effectiveViews = Math.max(koViews, Math.round((meta.enViews || 0) * 0.2));
      const viewScore = Math.log10(effectiveViews + 10) * 28;

      const hasValidThumb =
        page.thumbnail?.source &&
        ImageSearch.isValidPhoto(page.pageimage || page.thumbnail.source, null, page.thumbnail.width, page.thumbnail.height);

      const tourismMatchScore =
        (TOURISM_POSITIVE_REGEX.test(title) ? 20 : 0) +
        (TOURISM_POSITIVE_REGEX.test(categories) ? 14 : 0) +
        (/(유네스코|세계유산|국립공원|대표적|랜드마크|관광지|명소|유명한)/.test(extract) ? 12 : 0);

      const photoScore = hasValidThumb ? 18 : 0;
      const qualityScore = extract.length >= 160 ? 10 : 4;
      const proximityBonus = dist !== null && dist <= 30 ? 8 : 0;

      const totalScore = meta.weight + viewScore + tourismMatchScore + photoScore + qualityScore + proximityBonus;

      const enTitle = page.langlinks?.[0]?.['*'] || meta.enTitle || '';
      const category = classifySpot(title, extract);

      scoredSpots.push({
        id: `spot-${page.pageid}`,
        title,
        enTitle,
        extract,
        category,
        views: koViews,
        popularityScore: Math.round(totalScore),
        coords: pageCoord,
        distanceKm: dist !== null ? Math.round(dist * 10) / 10 : null,
        wikiUrl: page.fullurl || `https://ko.wikipedia.org/wiki/${encodeURIComponent(title)}`,
        photo: hasValidThumb
          ? {
              url: page.thumbnail.source,
              thumbUrl: page.thumbnail.source,
              width: page.thumbnail.width,
              height: page.thumbnail.height,
              fileName: page.pageimage || page.thumbnail.source,
              caption: `${title} 전경`,
              credit: 'Wikipedia / Wikimedia Commons',
              license: 'CC / Public Domain',
              sourceUrl: page.fullurl || ''
            }
          : null
      });
    }

    // 점수순 정렬 후 중복 성격 제거하며 Top 5 선별
    scoredSpots.sort((a, b) => b.popularityScore - a.popularityScore);
    const top5 = [];
    for (const spot of scoredSpots) {
      const isTooSimilar = top5.some(
        (chosen) =>
          chosen.title.replace(/\s+/g, '') === spot.title.replace(/\s+/g, '') ||
          (chosen.enTitle && spot.enTitle && chosen.enTitle === spot.enTitle)
      );
      if (!isTooSimilar) {
        top5.push(spot);
      }
      if (top5.length >= 5) break;
    }

    // 한국어 후보가 5곳 미만인 특수 해외 지역은 영문 후보로 보충
    if (top5.length < 5 && enFallbacks.length > 0) {
      for (const fb of enFallbacks) {
        if (top5.length >= 5) break;
        if (top5.some((s) => s.enTitle === fb.enTitle || s.title === fb.title)) continue;
        top5.push({
          id: `spot-en-${top5.length + 1}`,
          title: fb.title,
          enTitle: fb.enTitle,
          extract: fb.extract,
          category: classifySpot(fb.title, fb.extract),
          views: fb.views || 0,
          popularityScore: 70,
          coords: fb.coords,
          distanceKm: null,
          wikiUrl: fb.wikiUrl,
          photo: fb.photo
        });
      }
    }

    if (top5.length === 0) {
      throw new Error(`'${rawQuery}'에 대한 충분한 여행 명소 검색 결과를 찾지 못했습니다. 도시명이나 지역명(예: 제주도, 경주, 부산, 교토, 파리)으로 다시 입력해 주세요.`);
    }

    // 3단계: 여행지 대표 사진, 사진첩 및 5곳 명소 개별 사진 병렬 확보
    notify(`'${destination.displayName}'과(와) 명소 ${top5.length}곳에 어울리는 실제 여행 사진을 웹에서 가져오고 있어요...`);

    const [galleryPack, ...enrichedSpots] = await Promise.all([
      ImageSearch.fetchDestinationGallery(destination.displayName, destination.enTitle || destination.enBaseName, destination.primaryPhoto),
      ...top5.map((spot) => ImageSearch.enrichSpotPhoto(spot, destination.baseName, destination.enBaseName))
    ]);

    // 사진이 끝내 없는 명소에는 수집된 여행지 갤러리 사진 중 미사용 사진을 배정하거나 안전한 SVG 폴백 적용
    const usedUrls = new Set([galleryPack.heroPhoto.url]);
    enrichedSpots.forEach((s) => {
      if (s.photo?.url) usedUrls.add(s.photo.url);
    });

    const unusedGallery = galleryPack.gallery.filter((g) => !usedUrls.has(g.url));
    const finalSpots = enrichedSpots.map((spot, idx) => {
      if (spot.photo?.url) {
        return { ...spot, rank: idx + 1 };
      }
      const borrowed = unusedGallery.shift();
      if (borrowed) {
        return {
          ...spot,
          rank: idx + 1,
          photo: {
            ...borrowed,
            caption: `${destination.displayName} ${spot.title} 주변 풍경`
          }
        };
      }
      return {
        ...spot,
        rank: idx + 1,
        photo: {
          url: ImageSearch.buildFallbackSvgDataUri(spot.title),
          thumbUrl: ImageSearch.buildFallbackSvgDataUri(spot.title),
          caption: `${spot.title}`,
          credit: 'GoodPlace 기본 일러스트',
          license: 'Built-in',
          sourceUrl: '',
          isFallback: true
        }
      };
    });

    return {
      destination: {
        ...destination,
        heroPhoto: galleryPack.heroPhoto
      },
      spots: finalSpots,
      gallery: galleryPack.gallery
    };
  }

  return {
    searchDestinationAndTop5,
    extractBaseName
  };
})();
