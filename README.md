# GoodPlace — 실시간 웹 검색 기반 추천 여행지 웹 블로그

**GoodPlace**는 순수 **HTML, CSS, JavaScript**만으로 구현된 매거진 스타일의 추천 여행지 웹 블로그입니다.
랜딩 페이지에서 원하는 여행 장소를 입력하면, 실시간 웹 검색을 통해 대중적으로 인기가 높은 명소 **5곳**과 여행지에 맞는 실제 사진들을 수집하여, 마치 직접 여행을 다녀온 것처럼 생생한 1인칭 여행 블로그 페이지를 즉시 생성해 줍니다.

---

## 주요 기능

| 기능 | 설명 |
| :--- | :--- |
| **여행 장소 검색 랜딩 페이지** | 국내·해외 어떤 여행지든 입력할 수 있는 검색창과 인기 추천 여행지 퀵 선택 카드 제공 |
| **실시간 대중 인기 명소 5곳 탐색** | Wikipedia(한국어/영어) 관광 섹션, 관광지 분류, 위치 기반(GeoSearch), 30일 페이지뷰 인기도 점수를 결합해 대중적 인기 명소 5곳 자동 선별 |
| **맞춤형 실시간 웹 사진 수집** | 각 명소와 여행지에 어울리는 고화질 실제 사진을 Wikipedia & Wikimedia Commons에서 실시간 검색하고 출처와 함께 표시 |
| **1인칭 여행기 블로그 자동 구성** | 히어로 배너, 프롤로그, 한눈에 보는 5곳 코스 네비게이션, 스팟별 생생한 여행 스토리, 실전 팁, 여행 사진첩, 에필로그를 한 편의 블로그로 출력 |
| **편의 기능** | 라이트박스 사진 확대, 스크랩북 저장(`localStorage`), 최근 검색 기록, 공유 URL(`?q=여행지`), Markdown 내보내기, 인쇄/PDF 저장, 다크 모드 전환 |

---

## 프로젝트 폴더 구조

```text
goodplace/
├── index.html                           # 메인 랜딩 및 블로그 출력 페이지
├── css/
│   ├── reset.css                        # 브라우저 기본 스타일 초기화
│   ├── tokens.css                       # 컬러, 폰트, 간격, 다크 모드 디자인 토큰
│   ├── layout.css                       # 헤더, 히어로, 블로그 본문, 푸터 레이아웃
│   └── components.css                   # 검색창, 스팟 카드, 갤러리, 라이트박스, 스켈레톤 UI
├── js/
│   ├── config.js                        # 앱 설정, 인기 여행지 프리셋, API 상수
│   ├── webSearchService.js              # 실시간 여행지 및 인기 명소 5곳 웹 검색 엔진
│   ├── imageSearchService.js            # 여행지/명소 맞춤형 실시간 웹 사진 검색 및 필터링
│   ├── blogWriter.js                    # 1인칭 여행 블로그 기사 구성 및 Markdown 변환기
│   ├── uiRenderer.js                    # DOM 렌더링, 라이트박스, 스크랩북, 토스트 제어
│   └── app.js                           # 메인 컨트롤러 및 이벤트 바인딩
├── docs/
│   ├── ARCHITECTURE.md                  # 시스템 아키텍처 및 검색 랭킹 파이프라인
│   ├── DESIGN_SYSTEM.md                 # 타이포그래피, 컬러 및 반응형 UI 가이드
│   └── API_GUIDE.md                     # CORS 지원 공개 웹 검색 API 연동 명세
├── .agents/
│   └── skills/
│       ├── travel-destination-research/ # 대중 인기 여행지 Top 5 조사 스킬
│       │   └── SKILL.md
│       ├── travel-blog-writer/          # 1인칭 여행기 블로그 작성 스킬
│       │   └── SKILL.md
│       └── travel-photo-curator/        # 여행지 맞춤형 사진 검색 및 큐레이션 스킬
│           └── SKILL.md
├── AGENTS.md                            # 프로젝트 전역 에이전트 코딩/콘텐츠 규칙
├── README.md                            # 프로젝트 안내서
└── .gitignore                           # Git 제외 규칙
```

---

## 실행 방법

순수 HTML/CSS/JS로 제작되어 별도의 설치나 빌드 과정이 필요 없습니다.

1. **직접 실행**: `index.html` 파일을 크롬/엣지 등 최신 웹 브라우저로 바로 열기
2. **로컬 정적 서버 실행 (권장)**:
   ```bash
   # Python 내장 서버 예시
   python -m http.server 8080
   ```
   브라우저에서 `http://localhost:8080` 접속 후 원하는 여행지(예: `제주도`, `경주`, `부산`, `강릉`, `교토`, `파리`, `로마`)를 검색합니다.
3. **URL 파라미터 바로 검색**: `http://localhost:8080/?q=제주도` 형식으로 공유하면 해당 여행지 블로그가 자동 생성됩니다.

---

## 참고 문서 및 에이전트 스킬

- 아키텍처 문서: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- 디자인 시스템: [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md)
- 웹 검색 API 명세: [docs/API_GUIDE.md](./docs/API_GUIDE.md)
- 여행지 리서치 스킬: [.agents/skills/travel-destination-research/SKILL.md](./.agents/skills/travel-destination-research/SKILL.md)
- 여행 블로그 작성 스킬: [.agents/skills/travel-blog-writer/SKILL.md](./.agents/skills/travel-blog-writer/SKILL.md)
- 여행 사진 큐레이션 스킬: [.agents/skills/travel-photo-curator/SKILL.md](./.agents/skills/travel-photo-curator/SKILL.md)
