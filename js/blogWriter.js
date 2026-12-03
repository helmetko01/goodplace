/**
 * GoodPlace 1인칭 여행 블로그 생성기
 * 실시간 웹 검색으로 수집된 여행지 및 인기 명소 5곳 데이터를
 * 마치 직접 여행을 다녀온 것처럼 생생한 매거진형 여행기 기사로 구성합니다.
 */
window.GoodPlace = window.GoodPlace || {};

window.GoodPlace.BlogWriter = (function () {
  'use strict';

  /** 코스 순서별 시간대 및 여행 리듬 메타데이터 */
  const STOP_RHYTHM = [
    {
      timeLabel: '오전 09:30 · 여행의 첫인상',
      stayDuration: '약 1시간 30분 ~ 2시간',
      opener: (dest, title) =>
        `${dest} 여행의 첫 발걸음을 ${title}에서 시작했습니다. 여행지에 도착하자마자 가장 먼저 마주한 풍경 덕분에 설렘이 한순간에 실감으로 바뀌는 순간이었습니다.`,
      closing: (_dest, title) =>
        `아침 햇살이 부드럽게 내려앉는 시간대에 들르면 한결 여유롭게 ${title}의 분위기를 온전히 만끽할 수 있습니다.`
    },
    {
      timeLabel: '오전 11:30 · 핵심 하이라이트',
      stayDuration: '약 1시간 30분',
      opener: (dest, title) =>
        `첫 코스의 여운을 안고 향한 두 번째 목적지는 ${dest} 여행자라면 누구나 손꼽는 ${title}입니다. 왜 수많은 사람들이 이곳을 추천하는지 도착하자마자 단번에 고개가 끄덕여졌습니다.`,
      closing: (_dest, title) =>
        `사진으로만 보던 장면을 눈앞에서 직접 마주하니 감동이 배가 되었고, ${title} 주변을 천천히 거닐며 여행의 밀도가 확 깊어졌습니다.`
    },
    {
      timeLabel: '오후 14:00 · 오후의 깊은 몰입',
      stayDuration: '약 1시간 30분 ~ 2시간',
      opener: (dest, title) =>
        `든든하게 점심을 챙겨 먹은 뒤 오후 일정의 중심으로 선택한 곳은 ${title}입니다. 한낮의 생동감 속에서 ${dest}만의 고유한 결을 가장 진하게 느낄 수 있는 공간이었습니다.`,
      closing: (_dest, title) =>
        `잠시 걸음을 멈추고 주변 사람들의 표정과 풍경을 찬찬히 바라보는 것만으로도 ${title}에서의 시간이 오래도록 기억에 남았습니다.`
    },
    {
      timeLabel: '오후 16:30 · 감성이 깊어지는 시간',
      stayDuration: '약 1시간 ~ 1시간 30분',
      opener: (dest, title) =>
        `해가 서서히 기울기 시작할 무렵 발길을 옮긴 네 번째 장소는 ${title}입니다. 빛의 각도가 부드러워지면서 공간 전체가 한층 더 드라마틱한 색감으로 물들고 있었습니다.`,
      closing: (_dest, title) =>
        `카메라 셔터를 누르는 곳마다 엽서 같은 장면이 담겨, ${title}는 이번 여행 앨범에서 가장 아끼는 페이지가 되었습니다.`
    },
    {
      timeLabel: '저녁 18:30 · 완벽한 피날레',
      stayDuration: '약 1시간 30분',
      opener: (dest, title) =>
        `${dest}에서의 알찬 여정을 마무리하기 위해 선택한 마지막 스팟은 ${title}입니다. 하루 동안 차곡차곡 쌓인 여행의 여운을 정리하기에 이보다 더 어울리는 장소는 없었습니다.`,
      closing: (dest, title) =>
        `돌아서는 발걸음이 아쉬울 만큼 매력적이었던 ${title} 덕분에, 다음번 ${dest} 여행을 벌써부터 기약하게 되었습니다.`
    }
  ];

  /** 카테고리별 여행자 한마디 팁 */
  const CATEGORY_TIPS = {
    '자연·풍경': '편안한 운동화와 겉옷을 챙기면 산책로와 전망 포인트를 훨씬 쾌적하게 즐길 수 있습니다.',
    '역사·유적': '입구 안내판이나 오디오 가이드를 함께 살펴보면 공간에 담긴 이야기가 훨씬 생생하게 다가옵니다.',
    '문화·예술': '인기 전시나 체험 구역은 오후에 혼잡할 수 있으니 동선을 미리 확인하고 여유롭게 둘러보세요.',
    '랜드마크·야경': '낮 풍경과 해 질 녘 조명이 켜지는 순간을 함께 담을 수 있는 골든아워 방문을 추천합니다.',
    '로컬·핫플': '골목 구석구석 숨은 로컬 카페와 간식거리를 천천히 구경하며 현지 분위기를 느껴보세요.',
    '인기 명소': '주말과 성수기에는 방문객이 많으므로 조금 이른 시간이나 평일 방문 시 더욱 여유롭게 즐길 수 있습니다.'
  };

  /**
   * 긴 백과사전 요약을 읽기 좋은 2~3문장으로 자연스럽게 정제합니다.
   * @param {string} rawText 원본 텍스트
   * @param {number} [maxSentences=3] 최대 문장 수
   * @returns {string}
   */
  function formatReadableExtract(rawText, maxSentences = 3) {
    if (!rawText) return '';
    const cleaned = String(rawText)
      .replace(/\[\d+\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    // 마침표 기준 문장 분리 (한국어/영어 문장 대응)
    const sentences = cleaned
      .split(/(?<=[.!?다요])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10);

    if (sentences.length === 0) return cleaned.slice(0, 320);
    return sentences.slice(0, maxSentences).join(' ');
  }

  /**
   * 오늘 날짜를 한국어 매거진 표기 형식으로 반환합니다.
   * @returns {string}
   */
  function formatKoreanDate(date = new Date()) {
    return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
  }

  /**
   * 조회수를 읽기 쉬운 한국어 인기 지수 라벨로 변환합니다.
   * @param {number} views 최근 30일 조회수
   * @param {number} rank 순위(1~5)
   * @returns {string}
   */
  function formatPopularityBadge(views, rank) {
    if (views >= 10000) {
      return `월 ${(views / 10000).toFixed(1)}만+ 관심`;
    }
    if (views >= 1000) {
      return `월 ${(views / 1000).toFixed(1)}천+ 관심`;
    }
    if (views >= 100) {
      return `월 ${views.toLocaleString('ko-KR')}회 검색`;
    }
    return `인기 TOP ${rank}`;
  }

  /**
   * 명소 외부 지도 링크(구글 지도, 네이버 지도)를 생성합니다.
   * @param {Object} spot 명소 객체
   * @param {string} destName 여행지명
   * @returns {{googleMapsUrl: string, naverMapUrl: string}}
   */
  function buildMapLinks(spot, destName) {
    const query = encodeURIComponent(`${destName} ${spot.title}`);
    const googleMapsUrl = spot.coords
      ? `https://www.google.com/maps/search/?api=1&query=${spot.coords.lat},${spot.coords.lon}`
      : `https://www.google.com/maps/search/?api=1&query=${query}`;
    const naverMapUrl = `https://map.naver.com/p/search/${query}`;
    return { googleMapsUrl, naverMapUrl };
  }

  /**
   * 검색 결과({destination, spots, gallery})를 1인칭 여행 블로그 포스트 객체로 구성합니다.
   * @param {{destination: Object, spots: Array<Object>, gallery: Array<Object>}} searchResult
   * @returns {Object} 완성된 블로그 기사 객체
   */
  function composeBlogPost(searchResult) {
    const { destination, spots, gallery } = searchResult;
    const destName = destination.displayName;
    const spotNames = spots.map((s) => s.title);

    const headline = `직접 걸어본 ${destName} — 대중이 사랑하는 필수 명소 ${spots.length}곳 완벽 여행기`;
    const subheadline =
      spotNames.length >= 2
        ? `${spotNames[0]}부터 ${spotNames[spotNames.length - 1]}까지, 발길 닿는 곳마다 감탄이 이어졌던 ${destName} 핵심 코스 생생 기록`
        : `${destName}의 매력을 오롯이 담아낸 실시간 여행 가이드`;

    const destIntroFact = formatReadableExtract(destination.extract, 3);
    const prologue = [
      `오래전부터 꼭 한 번 제대로 걸어보고 싶었던 ${destName}으로 마침내 떠났습니다. 여행을 준비하며 많은 여행자들이 입을 모아 추천하는 대표 명소들을 추려 보았는데, 실제로 현장에 도착해 마주한 ${destName}은(는) 기대보다 훨씬 다채롭고 생생한 표정을 품고 있었습니다.`,
      destIntroFact,
      `이번 여행기에서는 ${destName}에서 대중적으로 가장 사랑받는 ${spots.length}곳(${spotNames.join(', ')})을 직접 다녀온 시선으로 차근차근 소개합니다. 처음 방문하는 분들도 그대로 따라 걷기 좋도록 동선과 실전 팁까지 알차게 담았습니다.`
    ];

    const chapters = spots.map((spot, idx) => {
      const rhythm = STOP_RHYTHM[idx] || STOP_RHYTHM[STOP_RHYTHM.length - 1];
      const factParagraph = formatReadableExtract(spot.extract, 4);
      const maps = buildMapLinks(spot, destName);
      const tipText = CATEGORY_TIPS[spot.category.label] || CATEGORY_TIPS['인기 명소'];

      return {
        stopNumber: `0${idx + 1}`,
        rank: idx + 1,
        id: `chapter-${idx + 1}`,
        title: spot.title,
        enTitle: spot.enTitle || '',
        category: spot.category,
        popularityLabel: formatPopularityBadge(spot.views, idx + 1),
        timeLabel: rhythm.timeLabel,
        stayDuration: rhythm.stayDuration,
        distanceLabel: spot.distanceKm !== null ? `중심지 기준 약 ${spot.distanceKm}km` : `${destName} 핵심 권역`,
        photo: spot.photo,
        paragraphs: [
          rhythm.opener(destName, spot.title),
          factParagraph,
          rhythm.closing(destName, spot.title)
        ],
        travelerQuote: `“${spot.title}에서 마주한 풍경은 이번 ${destName} 여행에서 가장 오래 기억에 남을 한 장면이었습니다.”`,
        tipText,
        wikiUrl: spot.wikiUrl,
        googleMapsUrl: maps.googleMapsUrl,
        naverMapUrl: maps.naverMapUrl,
        coords: spot.coords
      };
    });

    const epilogue = {
      title: `${destName} 여행을 마치며`,
      summary: `${spotNames.join(', ')}까지 ${spots.length}곳을 차례로 걸어본 이번 ${destName} 여행은 자연과 문화, 그리고 도시 특유의 생동감을 균형 있게 느낄 수 있는 시간이었습니다. 대중적으로 사랑받는 명소들은 역시 그만한 이유가 있다는 것을 매 순간 체감했습니다.`,
      highlights: [
        `대표 명소 ${spots.length}곳을 한 흐름으로 엮어 초행자도 헤매지 않는 알찬 동선`,
        `각 장소마다 다른 시간대의 빛과 분위기를 느낄 수 있는 다채로운 여행 경험`,
        `사진 찍기 좋은 포인트와 주변 산책 코스가 풍부해 누구나 만족할 만한 만족도`
      ],
      packingTip: `${destName}은(는) 걷는 구간과 야외 풍경이 많아 편한 신발과 보조배터리, 가벼운 겉옷을 준비하면 하루 종일 쾌적하게 여행할 수 있습니다.`
    };

    const totalTextLen =
      prologue.join('').length +
      chapters.reduce((sum, ch) => sum + ch.paragraphs.join('').length, 0) +
      epilogue.summary.length;
    const readingMinutes = Math.max(3, Math.round(totalTextLen / 420));

    return {
      id: `${destination.displayName}-${Date.now()}`,
      query: destination.query,
      destinationName: destName,
      wikiTitle: destination.wikiTitle,
      wikiUrl: destination.wikiUrl,
      enTitle: destination.enTitle,
      headline,
      subheadline,
      dateLabel: formatKoreanDate(),
      readingMinutes,
      spotCount: chapters.length,
      heroPhoto: destination.heroPhoto,
      prologue,
      chapters,
      gallery,
      epilogue,
      createdAt: new Date().toISOString()
    };
  }

  /**
   * 생성된 블로그 포스트를 다운로드 가능한 Markdown 문자열로 변환합니다.
   * @param {Object} post composeBlogPost 결과 객체
   * @returns {string} Markdown 텍스트
   */
  function toMarkdown(post) {
    const lines = [
      `# ${post.headline}`,
      '',
      `> ${post.subheadline}`,
      '',
      `- **여행지**: ${post.destinationName}`,
      `- **작성일**: ${post.dateLabel}`,
      `- **추천 명소**: ${post.spotCount}곳 (${post.chapters.map((c) => c.title).join(', ')})`,
      `- **예상 읽기 시간**: 약 ${post.readingMinutes}분`,
      '',
      '---',
      '',
      '## 여행 프롤로그',
      ''
    ];

    post.prologue.forEach((p) => {
      lines.push(p, '');
    });

    lines.push('## 한눈에 보는 추천 코스 TOP 5', '');
    post.chapters.forEach((ch) => {
      lines.push(`${ch.rank}. **${ch.title}** (${ch.category.label} · ${ch.timeLabel})`);
    });
    lines.push('', '---', '');

    post.chapters.forEach((ch) => {
      lines.push(`## STOP ${ch.stopNumber}. ${ch.title}`);
      lines.push(`*${ch.category.icon} ${ch.category.label} | ${ch.popularityLabel} | ${ch.timeLabel}*`, '');
      if (ch.photo && !ch.photo.isFallback) {
        lines.push(`![${ch.title}](${ch.photo.url})`, '');
      }
      ch.paragraphs.forEach((p) => {
        lines.push(p, '');
      });
      lines.push(`> ${ch.travelerQuote}`, '');
      lines.push(`- **추천 체류 시간**: ${ch.stayDuration}`);
      lines.push(`- **여행자 팁**: ${ch.tipText}`);
      lines.push(`- **지도 보기**: [Google 지도](${ch.googleMapsUrl}) · [네이버 지도](${ch.naverMapUrl})`);
      lines.push(`- **참고 정보**: [Wikipedia 원문](${ch.wikiUrl})`, '');
    });

    lines.push('---', '', `## ${post.epilogue.title}`, '', post.epilogue.summary, '');
    lines.push('### 이번 여행의 좋았던 포인트', '');
    post.epilogue.highlights.forEach((h) => lines.push(`- ${h}`));
    lines.push('', `> **여행 준비 팁**: ${post.epilogue.packingTip}`, '');
    lines.push('---', '*Generated by GoodPlace — 실시간 웹 검색 기반 추천 여행지 블로그*');

    return lines.join('\n');
  }

  return {
    composeBlogPost,
    toMarkdown
  };
})();
