# GoodPlace 시스템 아키텍처

## 1. 개요
GoodPlace는 백엔드 서버나 프록시 없이 **브라우저 내 순수 JavaScript**만으로 실시간 웹 검색, 인기 명소 5곳 랭킹, 맞춤형 사진 수집, 1인칭 블로그 문서 생성을 완결하는 클라이언트 중심(Client-Side) 웹 애플리케이션입니다.

## 2. 데이터 처리 파이프라인

```mermaid
flowchart TD
    A["사용자 여행지 입력 (랜딩 검색창)"] --> B["1단계: 여행지 정보 조회 (webSearchService)"]
    B --> B1["한국어/영어 Wikipedia 개요, 좌표, 대표 사진"]
    B --> B2["OpenStreetMap Nominatim 좌표 보강"]
    B1 & B2 --> C["2단계: 다중 전략 가볼 만한 곳 후보 수집"]
    C --> C1["여행지 문서 내 관광/명소 섹션 링크 추출"]
    C --> C2["Wikipedia 관광지/명소 카테고리 탐색"]
    C --> C3["좌표 기반 주변 명소 GeoSearch"]
    C --> C4["관광 키워드 웹 검색 + 영문 관광지 한국어 매핑"]
    C1 & C2 & C3 & C4 --> D["3단계: 노이즈 필터링 & 대중 인기도 스코어링"]
    D --> D1["최근 30일 페이지뷰 + 관광 연관도 + 사진 유무 합산"]
    D1 --> E["Top 5 인기 명소 확정"]
    E --> F["4단계: 명소별 사진 보강 & 여행지 갤러리 검색 (imageSearchService)"]
    F --> F1["Wikipedia PageImages + 영문 위키 교차 조회"]
    F --> F2["Wikimedia Commons 고화질 사진 검색 & 비사진 제외"]
    F1 & F2 --> G["5단계: 1인칭 여행 블로그 구성 (blogWriter)"]
    G --> H["6단계: 매거진형 블로그 화면 렌더링 (uiRenderer)"]
```

## 3. JavaScript 모듈 책임 분리

모든 스크립트는 전역 네임스페이스 `window.GoodPlace` 아래 역할별로 분리되어 있으며 `index.html`에서 의존성 순서대로 로드됩니다.

| 파일 | 네임스페이스 | 핵심 역할 |
| :--- | :--- | :--- |
| `js/config.js` | `GoodPlace.Config` | API 엔드포인트, 인기 추천 여행지 목록, 필터링 키워드, 로컬 스토리지 키 관리 |
| `js/webSearchService.js` | `GoodPlace.WebSearch` | 여행지 기본 정보 해석, 4중 전략 명소 후보 발굴, 노이즈 제거, 인기도 Top 5 선별 |
| `js/imageSearchService.js` | `GoodPlace.ImageSearch` | 명소별 대표 사진 보강(영문 위키/Wikimedia Commons) 및 여행지 사진첩 6~8장 수집 |
| `js/blogWriter.js` | `GoodPlace.BlogWriter` | 검색된 5곳 데이터를 프롤로그·코스 요약·1인칭 챕터·실전 팁·에필로그·Markdown으로 가공 |
| `js/uiRenderer.js` | `GoodPlace.UI` | 랜딩/로딩/블로그/에러 화면 전환, 라이트박스 모달, 스크랩북, 최근 검색, 토스트 UI 제어 |
| `js/app.js` | `GoodPlace.App` | 앱 부트스트랩, 폼/버튼 이벤트 연결, URL 쿼리(`?q=`) 동기화, 다크 모드 상태 관리 |

## 4. 인기도 기반 Top 5 선별 기준
1. **비관광 문서 제외**: 행정구역(동/읍/면/구/시), 인물, 선거, 사건·사고, 학교, 교통 일반 문서, 스포츠 구단 등을 정규식으로 배제합니다.
2. **인기도 점수 계산**:
   - 최근 30일 Wikipedia 조회수(`pageviews`) 로그 스케일 가중치
   - 관광/명소 섹션 및 관광지 카테고리 출처 가산점
   - 대표 사진 보유 여부 및 본문 품질 가산점
   - 명소 유형 키워드(폭포, 해수욕장, 궁, 성, 박물관, 타워, 마을, 사찰, 공원, 전망대, 시장 등) 가산점
3. **다양성 유지**: 제목이 지나치게 유사하거나 중복되는 항목을 제거하고 상위 5곳을 확정합니다.
