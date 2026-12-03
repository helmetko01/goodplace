---
name: travel-photo-curator
description: >-
  입력된 여행 장소와 5곳의 명소에 어울리는 실제 고화질 웹 사진을 검색하고,
  비사진 파일(지도, 국기, SVG 아이콘)을 필터링하며 저작권 출처를 표기할 때 사용하는 스킬입니다.
---

# 여행 사진 웹 검색 및 큐레이션 스킬

여행 블로그의 완성도를 결정하는 시각 자료를 실시간 웹 검색(Wikipedia PageImages & Wikimedia Commons API)으로 수집하고 품질을 보증하는 절차입니다.

## 사진 수집 우선순위

1. **1순위 — 한국어 Wikipedia 대표 사진 (`pageimages`)**
   - 명소 문서에 등록된 공식 대표 사진(`pithumbsize=1000`)을 최우선으로 확보합니다.
2. **2순위 — 영어 Wikipedia 교차 조회 (`langlinks` → `pageimages`)**
   - 한국어 문서에 사진이 없거나 비사진(지도/로고)인 경우, 연결된 영문 위키 문서에서 고화질 대표 사진을 조회합니다.
3. **3순위 — Wikimedia Commons 실시간 키워드 사진 검색**
   - `commons.wikimedia.org/w/api.php`의 `namespace=6`(File) 검색을 수행하여 명소명 또는 `<여행지> <명소명>`과 일치하는 실제 풍경 사진을 확보합니다.
4. **여행지 사진첩(갤러리) 수집**
   - 여행지 자체의 대표 풍경·거리·야경 사진 6~8장을 Wikimedia Commons에서 별도 수집해 블로그 하단 갤러리에 전시합니다.

## 품질 필터링 및 안전 규칙

- **허용 포맷**: `image/jpeg`, `image/png`, `image/webp`만 허용하고 `.svg`, `.pdf`, `.gif`, `.tif`를 제외합니다.
- **비사진 키워드 차단**: 파일명에 `map`, `flag`, `logo`, `coat_of_arms`, `emblem`, `locator`, `diagram`, `icon`, `seal`, `chart`가 포함된 항목은 제외합니다.
- **출처 표기**: Wikimedia Commons 메타데이터(`Artist`, `LicenseShortName`, `descriptionurl`)를 파싱하여 사진 하단 캡션과 라이트박스에 출처를 명시합니다.
- **오류 폴백**: 외부 이미지 로드 실패 시(`onerror`) 감각적인 SVG 여행지 플레이스홀더로 자동 전환하여 깨진 이미지를 방지합니다.
- 관련 구현 파일: [imageSearchService.js](../../../js/imageSearchService.js)
