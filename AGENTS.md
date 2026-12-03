# GoodPlace 여행 추천 웹 블로그 프로젝트 규칙

이 문서는 `goodplace` 프로젝트 워크스페이스에 적용되는 에이전트 개발 규칙입니다.

## 1. 기술 스택 제약 (Pure Web Standard)
- **순수 HTML, CSS, JavaScript만 사용**합니다. React, Vue, Tailwind, 번들러(Webpack/Vite), 백엔드 서버 프레임워크를 도입하지 않습니다.
- 별도 빌드 과정 없이 `index.html`을 브라우저나 정적 파일 서버에서 바로 실행할 수 있어야 합니다.
- `file://` 및 `http://localhost` 환경 모두에서 CORS 오류 없이 스크립트가 로드되도록 전역 네임스페이스(`window.GoodPlace`) 기반의 모듈 스크립트 구조를 유지합니다.

## 2. 언어 및 콘텐츠 원칙
- 모든 UI 텍스트, 코드 주석, 문서(`.md`), 스킬(`SKILL.md`)은 자연스러운 한국어로 작성합니다.
- 여행 블로그 출력 본문은 실제 여행자가 직접 다녀온 것처럼 생생한 1인칭 시점의 에디토리얼 문체를 유지합니다.
- 검색을 통해 수집된 사실 정보(설명, 좌표, 인기도, 출처 URL)를 바탕으로 콘텐츠를 구성하며 존재하지 않는 사실을 임의로 지어내지 않습니다.

## 3. 웹 검색 및 이미지 처리 기준
- 사용자가 입력한 여행 장소에 대해 실시간 웹 검색(Wikipedia API, Wikivoyage API, Wikimedia Commons API, OpenStreetMap Nominatim 등 CORS 지원 공개 API)을 수행하여 대중적 인기가 높은 명소 **정확히 5곳**을 선별합니다.
- 모든 명소와 히어로 배너, 갤러리 이미지는 입력된 여행 장소와 일치하는 실제 웹 사진을 사용합니다.
- 지도, 국기, 로고, SVG 아이콘 등 사진이 아닌 파일은 필터링하고, 이미지 로드 실패 시 안전한 폴백 처리를 제공합니다.
- 외부 이미지 및 텍스트 출처(Wikimedia Commons, Wikipedia 등)를 투명하게 표기합니다.

## 4. 코드 품질 및 접근성
- CSS는 `tokens.css`에 정의된 디자인 토큰(CSS Custom Properties)을 우선 사용합니다.
- 모든 외부 데이터는 DOM 삽입 전 XSS 방지용 이스케이프(`escapeHtml`)를 거칩니다.
- 모바일·태블릿·데스크톱 반응형 레이아웃과 키보드 접근성(`aria-label`, 포커스 링)을 보장합니다.
