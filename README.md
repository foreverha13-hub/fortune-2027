# 2027 정미년 신년운세 · 사주 오행 무료 계산기

2027 정미년(丁未年 · 붉은 양의 해) 신년운세·사주를 설치 없이 브라우저에서 무료로 계산하는 정적 웹앱입니다. 외부 API·CDN·폰트 요청이 0건이며, 입력한 생년월일은 서버로 전송되지 않습니다.

- 공개 주소: `https://foreverha13-hub.github.io/fortune-2027/`
- 저장소: `foreverha13-hub/fortune-2027` · GitHub Pages `main / (root)` · `.nojekyll` 포함
- Google Search Console 속성(URL 접두어) · 소유확인 메타: `<meta name="google-site-verification" content="mv__CUnzqFUcFL1ciuEWTpu5w4YwCf8nHWPSEFSsvF4">` · 루트 `google275d23a89fcadc84.html`
- 기준일: 2026-12-26 · 만든 사람: 정윤수

## 파일 구성

| 파일 | 내용 |
| --- | --- |
| `index.html` | 4탭 마크업 · SEO 메타(OG·Twitter·canonical) · JSON-LD(WebApplication + FAQPage 6문) · FAQ · 크로스링크 · 면책 |
| `styles.css` | 딥 버건디·차콜·웜 크림·소프트 골드 테마, 모바일 우선(390px) 반응형, 큰 글자·큰 버튼 |
| `saju.js` | 만세력·오행 엔진(UMD, 외부 의존 없음) — 입춘/12절 절입 시각, 연·월·일·시주, 오행 분포, 지지·오행 관계 |
| `fortune-data.js` | 12띠·월별·오행 가이드·타로 12장·FAQ 데이터. `work/kmong-products/08-fortune-2027-kit/build/fortune_data.py` 에서 자동 생성(키트 PDF·엑셀과 같은 원본) |
| `app.js` | 탭·폼·결과 렌더·오행 차트·12띠·월별 그래프·궁합·타로(하루 1장 localStorage)·Canvas 결과 카드 PNG·복사 공유 |
| `robots.txt` · `sitemap.xml` · `.nojekyll` | SEO·GitHub Pages |
| `tests/verify_saju.py` | Python 독립 만세력 엔진 ↔ 외부 기준표 36건(144항목) + KASI 절입 14건(±10분) + 60갑자 순환·입춘 경계·시주·오행·관계 검산 |
| `tests/e2e_verify.py` | Playwright Chromium E2E(모바일 390×844 · 데스크톱 1280×800) — JS 엔진 ↔ 같은 기준표 · 4탭 · 저장/복사 · 타로 · 궁합 · 오류 0 · 외부 요청 0 · 가로 넘침 0 |
| `preview/` | `mobile_result.png` · `mobile_zodiac.png` · `mobile_tarot.png` · `desktop_home.png` |
| `tests/verify_card_mobile.png` | 결과 카드 PNG 실제 산출물(1080×1350) |

## 만세력·오행 계산 방식

- **연주**: 입춘(태양 황경 315°) 절입 시각으로 전환. 2027년 입춘은 2월 4일 10시 46분경(KASI 발표)이고, 그 전 출생은 2026년 병오년(말띠)으로 계산해 결과에 "입춘 전 출생 → 전년 기준" 안내를 표시합니다. 2027년은 육십갑자 44번째 **정미(丁未)**.
- **월주**: 12절(입춘·경칩·청명·입하·망종·소서·입추·백로·한로·입동·대설·소한) 절입 시각 기준, 연간에 따른 오호둔(五虎遁).
- **일주**: 율리우스 적일(JDN) 기반 60갑자 순환 — **2000-01-01 = 戊午日(55번)** 기준. `(JDN + 49) mod 60` 과 같은 값.
- **시주**: 2시간 시진(자시 23:00~01:00), 일간에 따른 오서둔(五鼠遁). 시간을 모르면 시주를 뺀 6글자. 일주는 자정에 바뀝니다(조자시설을 쓰는 만세력과 밤 11시대 출생이 하루 차이 날 수 있음).
- **절입 시각**은 Meeus 태양 황경 근사식으로 계산합니다. KASI 발표 시각 14건과 대조해 최대 오차 **6.8분**(±10분 이내). 입력은 시(hour) 단위이므로 절입과 몇 분 차이 나는 경계 출생은 공식 만세력으로 재확인하라고 안내합니다. 시각은 한국 표준시(KST) 기준이며 출생지 경도 보정(진태양시)은 하지 않습니다.
- **오행 5색 분포**: 8글자(시 모름이면 6글자)의 천간·지지 오행을 木·火·土·金·水로 세어 비율 막대로 표시. 적은 오행을 "보완 오행"으로 삼아 행운의 색·방향·습관을 제안합니다.
- **2027 운세**: 정미년 未토와 띠 지지의 관계(육합 +26, 삼합 반합 +21, 방합 +16, 무난 +10, 본명년 +12, 파 +2, 형 0, 해 −4, 충 −10)와 띠 오행 보정(火+3·土+2·金+1·木−1·水−2)으로 총운을, 일간 오행과 丁火·未土의 관계로 재물·직장·건강·애정을 보정합니다.
- **월별 흐름**: 2027년 1~12월 월건(辛丑·壬寅·癸卯·甲辰·乙巳·丙午·丁未·戊申·己酉·庚戌·辛亥·壬子, 15일 정오 기준)과 띠 지지의 관계로 점수·한 줄 팁을 생성합니다.
- **궁합**: 두 사람의 띠(연지) 관계 + 일간 오행 상생·상극으로 점수·조언을 계산합니다.
- **타로**: 자체 제작 SVG 카드 12장(저작권 안전), 하루 1장 `localStorage` 키 `fortune2027_tarot_v1` 에 날짜와 함께 저장.

## 검증 결과 (2026-12-26)

- `tests/verify_saju.py` — **215/215 통과**. 외부 만세력 기준표 **36건**(연·월·일·시 144항목, sajuchord·datedb·밑줄사주·DoLink·saju-rok) 100% 일치, KASI 절입 14건 최대 오차 6.8분, 60일 순환·JDN 공식·입춘 경계·오행 합계·월건·관계 검사 통과.
- `tests/e2e_verify.py` — **98/98 통과** (2026-12-31 8호 크몽 병행 버튼 #998021 추가 후 재실행).
  - JS 엔진이 같은 기준표 36건(144항목)과 절입 14건을 모두 통과.
  - 모바일: 빈 입력 오류, 1990-05-15 14시 → 庚午·辛巳·庚辰·癸未 / 일간 庚(金) / 오행 金3·火2·土2·水1·木0 / 총운 97 / 재물 95·직장 97·건강 88·애정 95 / 행운 색 "그린·청록"·숫자 "8 · 8"·방향 "동쪽", 2027-01-20 입춘 전 → 말띠+안내, 2027-02-04 12시 → 양띠, 시간 모름 6글자.
  - 결과 카드 PNG 다운로드(1080×1350, 50KB 이상, `2027_신년운세_윤수.png`) · 클립보드 공유 문구 · 12띠 카드 12개·상세(말 95점·양 잘 맞음·7월 좋은 달·1·12월 조심) · 월별 그래프 12개·행 12개·월건 12개 · 궁합(말×양=육합) · 타로 뒤집기·하루 1장·새로고침 유지.
  - 콘솔 오류 0 · pageerror 0 · 외부 네트워크 요청 0 · 모바일/데스크톱 가로 넘침 0 · 과장·보장 문구 0.
  - SEO: title·description·canonical·og·twitter·robots·JSON-LD(@graph 2개·Question 6개)·robots.txt·sitemap.xml·.nojekyll 확인.
- 스크린샷: `preview/mobile_result.png` · `preview/mobile_zodiac.png` · `preview/mobile_tarot.png` · `preview/desktop_home.png` (모두 직접 열어 글자 잘림·겹침·깨짐 없음 확인).

### 실행 명령

```bash
python3 tests/verify_saju.py
LD_LIBRARY_PATH=/workspace/.syslibs/usr/lib/x86_64-linux-gnu:/workspace/.syslibs/lib/x86_64-linux-gnu \
PYTHONPATH=/workspace/.pylib python3 tests/e2e_verify.py
# 데이터 갱신(8호 키트와 공용 원본)
python3 ../kmong-products/08-fortune-2027-kit/build/make_webdata.py
```

## 수익화 자리

- 결과 화면 하단 `#kit8-card` — **8호 디지털 상품** 「2027 정미년 사주 오행 워크북 PDF 키트」 판매 카드(12,900원 · PDF 37쪽 + 엑셀 4시트 + README) · 래피드 `https://www.latpeed.com/products/Qaato` "지금 바로 받기" 링크 + 크몽 병행 `https://kmong.com/gig/998021`(13,000원, 1,000원 단위 가격 제약) "같은 키트 크몽에서도 받기" 버튼(2026-12-31 승인).
- 하단 "함께 써 보면 좋은 무료 웹앱" — 기존 무료 웹앱 5종(연말정산·출산지원금·PSST·제철밥상·포켓몬 카드) 크로스링크.
- "신년 준비에 좋은 유료 키트 (래피드)" — 6호 `https://www.latpeed.com/products/mv6gS`(29,000원), 7호 `https://www.latpeed.com/products/Ig5kh`(19,000원). 운영자 본인 상품 안내 문구 포함.
- `index.html` 주석 `ADSENSE-SLOT` · `COUPANG-SLOT` — 방문자가 늘면 Google AdSense 반응형 광고, 쿠팡 파트너스 링크(대가성 문구 포함)를 넣을 자리. 가짜 링크·가짜 광고 없음.
- 면책 문구(`#disclaimer`) 항상 표시: "전통 명리·12띠를 활용한 재미·참고용 콘텐츠이며, 투자·의료·법률·진로 등의 과학적·전문적 조언을 대체하지 않습니다."

## 배포·검색 등록 메모

1. 저장소 `fortune-2027`(Public) 생성 → Pickle GitHub 앱 설정(`196019681`)에 저장소 추가 → `main` push → Pages `main / (root)` 활성화 완료(2026-12-27).
2. 라이브 검증: `tests/live_verify.py` (HTTP 200 · 라이브 DOM · 4탭 · `#kit8-card` Qaato·크몽 #998021 링크 · 외부 요청 0 · 콘솔 오류 0 · 스크린샷 `live_mobile.png`·`live_desktop.png`).
3. Google Search Console(foreverha13@gmail.com) — URL 접두어 속성 등록 · 소유 확인 · `/sitemap.xml` 제출 · 홈 색인 생성 요청 완료(2026-12-27).
4. 2027년 2월 4일 입춘 전후로 `index.html` 의 "2027 입춘 2월 4일 10시 46분경" 문구가 맞는지 한 번 더 확인합니다.
