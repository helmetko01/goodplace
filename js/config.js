/**
 * GoodPlace 전역 설정 및 상수 정의 모듈
 * 순수 HTML/CSS/JS 환경에서 별도 빌드 없이 동작하도록 전역 네임스페이스를 구성합니다.
 */
window.GoodPlace = window.GoodPlace || {};

window.GoodPlace.Config = (function () {
  'use strict';

  /** 공개 CORS 지원 API 엔드포인트 */
  const API = {
    KO_WIKI: 'https://ko.wikipedia.org/w/api.php',
    EN_WIKI: 'https://en.wikipedia.org/w/api.php',
    COMMONS: 'https://commons.wikimedia.org/w/api.php',
    NOMINATIM: 'https://nominatim.openstreetmap.org/search',
    TIMEOUT_MS: 10000
  };

  /** 로컬 스토리지 키 */
  const STORAGE_KEYS = {
    RECENT_SEARCHES: 'goodplace_recent_searches_v1',
    BOOKMARKS: 'goodplace_bookmarks_v1',
    THEME: 'goodplace_theme_v1'
  };

  /** 동음이의어 가능성이 높은 대표 여행지 보정 매핑 */
  const DESTINATION_ALIASES = {
    '파리': '파리 (프랑스)',
    '광주': '광주광역시',
    '제주': '제주도',
    '부산': '부산광역시',
    '서울': '서울특별시',
    '대구': '대구광역시',
    '인천': '인천광역시',
    '대전': '대전광역시',
    '울산': '울산광역시',
    '경주': '경주시',
    '강릉': '강릉시',
    '여수': '여수시',
    '전주': '전주시',
    '속초': '속초시',
    '통영': '통영시',
    '거제': '거제시',
    '남해': '남해군',
    '양양': '양양군',
    '춘천': '춘천시',
    '안동': '안동시',
    '목포': '목포시',
    '군산': '군산시',
    '포항': '포항시',
    '도쿄': '도쿄도',
    '교토': '교토시',
    '오사카': '오사카시',
    '후쿠오카': '후쿠오카시',
    '삿포로': '삿포로시',
    '오키나와': '오키나와현',
    '뉴욕': '뉴욕',
    '런던': '런던',
    '로마': '로마',
    '바르셀로나': '바르셀로나',
    '프라하': '프라하',
    '방콕': '방콕',
    '다낭': '다낭',
    '시드니': '시드니',
    '타이베이': '타이베이시',
    '싱가포르': '싱가포르',
    '하와이': '하와이주'
  };

  /** 랜딩 페이지 인기 추천 여행지 프리셋 */
  const POPULAR_DESTINATIONS = [
    {
      name: '제주도',
      subtitle: '에메랄드 바다와 화산 오름의 섬',
      tag: '국내 자연',
      query: '제주도',
      emoji: '🌊'
    },
    {
      name: '경주',
      subtitle: '천년 신라의 숨결이 머무는 노천 박물관',
      tag: '역사 감성',
      query: '경주',
      emoji: '🏛️'
    },
    {
      name: '부산',
      subtitle: '바다와 야경, 활기찬 골목이 공존하는 항구',
      tag: '도시·바다',
      query: '부산',
      emoji: '🌉'
    },
    {
      name: '강릉',
      subtitle: '동해안 소나무 숲과 커피 향기 가득한 해변',
      tag: '힐링 여행',
      query: '강릉',
      emoji: '☕'
    },
    {
      name: '교토',
      subtitle: '고즈넉한 사찰과 전통 거리가 이어지는 고도',
      tag: '해외 인기',
      query: '교토',
      emoji: '⛩️'
    },
    {
      name: '파리',
      subtitle: '예술과 낭만이 흐르는 센강의 도시',
      tag: '유럽 로망',
      query: '파리',
      emoji: '🗼'
    }
  ];

  /** 빠른 검색 추천 칩 */
  const QUICK_CHIPS = [
    '제주도', '부산', '경주', '여수', '전주', '서울', '강릉', '교토', '도쿄', '파리', '로마', '바르셀로나'
  ];

  /** 비사진 미디어 차단 정규식 (지도, 국기, 로고, 아이콘 등) */
  const NON_PHOTO_REGEX = /(flag|coat[_\s-]?of[_\s-]?arms|emblem|logo|seal|map|locator|location|diagram|chart|graph|icon|symbol|signature|stamp|blank|outline|silhouette|vector|plan|blueprint|floorplan|route|metro|subway|line[_\s-]?map|population|election|wikivoyage|commons-logo|question_book|edit-clear|ambox|disambig|기장|문장|휘장|로고|지도|위치도|국기|도표|노선도|행정구역)/i;

  /** 관광 명소가 아닌 문서 제목 차단 정규식 */
  const EXCLUDED_TITLE_REGEX = /(목록|분류:|틀:|위키백과:|포털:|의 역사|의 지리|의 정치|의 경제|의 교통|의 인구|의 기후|의 교육|의 행정|의 세계유산|의 관광|의 문화재|의 국립공원|의 해수욕장|의 박물관|의 명소|의 자연|세계유산$|선거구|국회의원|시장 선거|도지사|사건|사고|참사|범죄|살인|화재|지진|태풍|전투|전쟁|학살|조약|선언|방송국|텔레비전|라디오|신문사|출판사|대학교$|고등학교$|중학교$|초등학교$|유치원$|특수학교|교육청|경찰서|소방서|세무서|우체국|법원|검찰청|구치소|교도소|군청$|시청$|구청$|읍사무소|면사무소|주민센터|병원$|의료원$|보건소|축구단|야구단|농구단|배구단|FC$|유나이티드|버스|시내버스|고속도로|국도 제|지방도 제|철도 노선|지하철|도시철도|IC$|JC$|분기점|나들목|휴게소|터널$|정당|기업|주식회사|은행$|인물 목록|출신 인물)/i;

  /** 행정구역 단위 문서 제외 패턴 (단, 명소로 유명한 섬/마을/거리는 별도 예외 처리) */
  const ADMIN_UNIT_REGEX = /(특별시|광역시|특별자치시|특별자치도|자치구|자치시|행정시|군|읍|면|리)$/;

  /** 비관광 카테고리 차단 키워드 */
  const EXCLUDED_CATEGORY_REGEX = /(행정 구역|대한민국의 시|대한민국의 군|대한민국의 구|대한민국의 읍|대한민국의 면|대한민국의 동|선거구|정치인|인물|출신|기업|학교|대학|병원|사건|사고|재난|스포츠단|축구|야구|방송|언론|도로|고속도로|동음이의)/i;

  /** 관광 명소 가산점 키워드 */
  const TOURISM_POSITIVE_REGEX = /(관광|명소|유산|국립공원|도립공원|해수욕장|해변|비치|폭포|계곡|오름|산$|봉$|섬$|도$|호수|저수지|동굴|주상절리|박물관|미술관|기념관|과학관|수족관|아쿠아리움|식물원|동물원|수목원|테마파크|놀이공원|궁$|궁전|왕궁|성$|성곽|산성|읍성|행궁|서원|향교|사찰|절$|사$|암$|신사|성당|대성당|교회|모스크|사원|타워|전망대|스카이|다리|대교|광장|거리|골목|시장|야시장|마을|한옥|문화마을|벽화마을|공원|정원|숲|항$|포구|등대|케이블카|온천|리조트|유적|유적지|고분|왕릉|릉$|탑$|루$|정$|문$|랜드마크|카페거리|플라자|피어|부두|운하)/i;

  /** 카테고리 자동 분류 규칙 */
  const SPOT_CATEGORIES = [
    { label: '자연·풍경', icon: '🌿', regex: /(해수욕장|해변|폭포|산|봉|오름|섬|도|호수|동굴|계곡|숲|수목원|식물원|공원|정원|주상절리|바다|곶|반도|국립공원|운하|강)/i },
    { label: '역사·유적', icon: '🏛️', regex: /(궁|궁전|성|산성|읍성|사찰|신사|성당|대성당|사원|유적|고분|왕릉|서원|향교|탑|문|한옥|성곽|문화재|기념비|절|사$|암$)/i },
    { label: '문화·예술', icon: '🎨', regex: /(박물관|미술관|기념관|전시관|예술|극장|오페라|도서관|문화마을|벽화|갤러리|과학관|아쿠아리움|수족관)/i },
    { label: '랜드마크·야경', icon: '✨', regex: /(타워|전망대|대교|다리|광장|등대|케이블카|스카이|랜드마크|빌딩|센터|개선문|시계탑|관람차)/i },
    { label: '로컬·핫플', icon: '🏮', regex: /(시장|거리|골목|마을|항|포구|부두|카페|플라자|쇼핑|테마파크|리조트|온천|야시장|지구|스트리트)/i }
  ];

  return {
    API,
    STORAGE_KEYS,
    DESTINATION_ALIASES,
    POPULAR_DESTINATIONS,
    QUICK_CHIPS,
    NON_PHOTO_REGEX,
    EXCLUDED_TITLE_REGEX,
    ADMIN_UNIT_REGEX,
    EXCLUDED_CATEGORY_REGEX,
    TOURISM_POSITIVE_REGEX,
    SPOT_CATEGORIES
  };
})();
