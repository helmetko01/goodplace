# GoodPlace 웹 검색 및 이미지 검색 API 가이드

순수 HTML/CSS/JS 환경에서 별도 API 키나 백엔드 프록시 없이 동작하도록 **CORS(`origin=*`)를 공식 지원하는 공개 웹 API**를 조합하여 사용합니다.

## 1. 사용 중인 공개 API 목록

| API | 엔드포인트 | 용도 | CORS 방식 |
| :--- | :--- | :--- | :--- |
| **한국어 Wikipedia API** | `https://ko.wikipedia.org/w/api.php` | 여행지 개요, 관광 섹션 링크, 관광지 카테고리, 명소 검색, 30일 조회수(`pageviews`), 대표 사진 | `origin=*` 쿼리 파라미터 |
| **영어 Wikipedia API** | `https://en.wikipedia.org/w/api.php` | 해외 여행지 관광 카테고리(`Tourist attractions in ...`), 고화질 대표 사진 교차 조회, 한국어 인터위키(`langlinks`) 매핑 | `origin=*` 쿼리 파라미터 |
| **Wikimedia Commons API** | `https://commons.wikimedia.org/w/api.php` | 여행지 및 명소 맞춤형 고화질 실제 사진 검색, 사진 저작자/라이선스 메타데이터 조회 | `origin=*` 쿼리 파라미터 |
| **OpenStreetMap Nominatim** | `https://nominatim.openstreetmap.org/search` | Wikipedia에 좌표가 없는 여행지의 위도/경도 보강 조회 | 기본 CORS 허용 |

## 2. 사진 필터링 규칙 (`imageSearchService.js`)
검색된 미디어가 실제 여행 풍경 사진인지 보장하기 위해 아래 항목을 자동 제외합니다.
- 확장자/MIME: `image/svg+xml`, `.pdf`, `.tif`, `.ogg`, `.webm`, `.gif` 등 비사진 포맷 제외 (`image/jpeg`, `image/png`, `image/webp`만 허용)
- 파일명 패턴: `flag`, `coat_of_arms`, `emblem`, `logo`, `map`, `location`, `locator`, `diagram`, `chart`, `icon`, `symbol`, `seal`, `stamp`, `signature`, `portrait` 등 지도·국기·문장·아이콘 제외
- 해상도 기준: 가로 400px 미만 또는 극단적 종횡비(배너 띠, 세로로 지나치게 긴 이미지) 제외

## 3. 안정성 및 오류 처리
- 각 외부 요청에는 `AbortController` 기반 타임아웃(기본 10초)을 적용하여 특정 API가 지연되어도 전체 검색이 멈추지 않습니다.
- 다중 검색 전략을 `Promise.allSettled`로 병렬 실행하여 일부 API가 실패해도 확보된 결과로 블로그를 정상 생성합니다.
- 모든 `<img>` 요소에는 안전한 폴백 이미지 핸들러를 연결하여 깨진 이미지가 노출되지 않도록 보호합니다.
