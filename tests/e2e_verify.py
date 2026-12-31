#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Playwright(Chromium) E2E 검증 — 2027 정미년 신년운세·사주 웹앱 (fortune-2027-webapp)

1) 만세력 엔진(JS) ↔ 외부 만세력 기준표 36건(연·월·일·시 144항목) + 절입 시각 14건(±10분) 대조
2) 모바일(390×844)
   - 4탭 전환 · 폼 검증 · 사주 4기둥 · 오행 분포 · 총운/세부 점수 · 행운 아이템 · 입춘 전 안내
   - 결과 카드 PNG 저장(download) · 클립보드 복사 · 면책 · 8호 키트 판매 카드 · 크로스링크 5종 · 래피드 3종
   - 12띠 카드 12개 · 상세 · 월별 그래프 · 월별 12행 · 월건 · 궁합 · 타로 뒤집기/하루 1장 유지/새로고침 유지
3) 데스크톱(1280×800) · JSON-LD · meta · robots/sitemap/.nojekyll · 금지 문구 0
4) 콘솔 오류 0 · pageerror 0 · 외부 네트워크 요청 0 · 가로 넘침 0
5) 스크린샷: preview/mobile_result.png · mobile_zodiac.png · mobile_tarot.png · desktop_home.png

실행:
  LD_LIBRARY_PATH=/workspace/.syslibs/usr/lib/x86_64-linux-gnu:/workspace/.syslibs/lib/x86_64-linux-gnu \
  PYTHONPATH=/workspace/.pylib python3 tests/e2e_verify.py
"""
import datetime
import functools
import http.server
import json
import os
import sys
import threading
import urllib.request

from playwright.sync_api import sync_playwright
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)
PREVIEW = os.path.join(BASE, "preview")
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.abspath(os.path.join(BASE, "..", "kmong-products", "08-fortune-2027-kit", "build")))
import verify_saju as VS  # noqa: E402

try:
    import fortune_data as FD
except Exception:  # pragma: no cover
    FD = None

WEBAPP = "https://foreverha13-hub.github.io/fortune-2027/"
APPS = [
    "https://foreverha13-hub.github.io/salary-tax-calc/",
    "https://foreverha13-hub.github.io/business-plan-psst/",
    "https://foreverha13-hub.github.io/seasonal-table/",
    "https://foreverha13-hub.github.io/pokemon-card-price-Public-/",
    "https://foreverha13-hub.github.io/baby-benefit-2027/",
]
LATPEED = ["https://www.latpeed.com/products/mv6gS", "https://www.latpeed.com/products/Ig5kh", "https://www.latpeed.com/products/Qaato"]
KMONG_KIT8 = "https://kmong.com/gig/998021"  # 8호 크몽 병행 판매
ALLOWED = set(APPS) | set(LATPEED) | {KMONG_KIT8}
DISCLAIMER = "전통 명리·12띠를 활용한 재미·참고용 콘텐츠이며, 투자·의료·법률·진로 등의 과학적·전문적 조언을 대체하지 않습니다."
FORBIDDEN = ["무조건", "100% 확정", "100% 지급", "반드시 지급", "보장합니다", "확정 보장", "확실히 받", "무조건 받"]
KST = datetime.timezone(datetime.timedelta(hours=9))

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("  PASS  " if cond else "  FAIL  ") + name + ("" if cond else "  → " + str(detail)[:400]))
    return bool(cond)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def start_server():
    handler = functools.partial(Quiet, directory=BASE)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def attach(page, bucket):
    page.on("console", lambda m: bucket["console"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: bucket["pageerrors"].append(str(e)))
    page.on("request", lambda r: bucket["external"].append(r.url)
            if not (r.url.startswith(bucket["base"]) or r.url.startswith("data:") or r.url.startswith("blob:")) else None)


def txt(page, sel):
    return page.inner_text(sel).strip()


def scroll_to(page, sel, extra=64):
    page.evaluate(
        "(a) => { const el = document.querySelector(a[0]); if (!el) return;"
        "const tabs = document.querySelector('.tabs'); const off = (tabs ? tabs.getBoundingClientRect().height : 0) + a[1];"
        "const y = el.getBoundingClientRect().top + window.pageYOffset - off;"
        "window.scrollTo({top: Math.max(0, y), left: 0, behavior: 'instant'}); }", [sel, extra])
    page.wait_for_timeout(200)


def check_overflow(page, label):
    sw = page.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
    iw = page.evaluate("() => window.innerWidth")
    check("%s 가로 넘침 없음 (%s ≤ %s)" % (label, sw, iw), sw <= iw + 1, "scrollWidth=%s innerWidth=%s" % (sw, iw))


def main():
    os.makedirs(PREVIEW, exist_ok=True)
    srv, port = start_server()
    base = "http://127.0.0.1:%d" % port
    url = base + "/index.html"

    # Python 기대값(단일 원본 fortune_data)
    zi_totals = {z["name"]: z["total"] for z in FD.build_zodiacs()} if FD else {}
    zlist = FD.build_zodiacs() if FD else []
    horse = [z for z in zlist if z["name"] == "말"][0] if FD else None
    sheep = [z for z in zlist if z["name"] == "양"][0] if FD else None
    expected_horse_subs = {"재물": min(97, horse["subs"]["재물"] + 4), "직장": min(97, horse["subs"]["직장"] + 2),
                           "건강": min(97, horse["subs"]["건강"] + 0), "애정": min(97, horse["subs"]["애정"] + 1)} if horse else {}
    expected_horse_total = max(45, min(98, horse["total"] + round((4 + 2 + 0 + 1) / 3))) if horse else 0

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # =====================================================================
        # A) 엔진(JS) ↔ 외부 기준표
        # =====================================================================
        ectx = browser.new_context(viewport={"width": 390, "height": 844})
        epage = ectx.new_page()
        epage.goto(url)
        epage.wait_for_function("() => !!(window.Saju && window.FORTUNE_DATA)")
        cases = []
        for (y, m, d, hf, ey, em, ed, eh, src) in VS.REFERENCE:
            h = int(hf)
            mi = int(round((hf - h) * 60))
            cases.append({"y": y, "m": m, "d": d, "hour": h, "minute": mi, "ey": ey, "em": em, "ed": ed, "eh": eh, "src": src})
        js_res = epage.evaluate(
            "(cases) => cases.map(c => { const r = Saju.computePillars({y:c.y,m:c.m,d:c.d,hour:c.hour,minute:c.minute});"
            " return {year:r.year.hanja, month:r.month.hanja, day:r.day.hanja, hour:r.hour ? r.hour.hanja : null}; })", cases)
        ref_ok = 0
        for c, r in zip(cases, js_res):
            tag = "%04d-%02d-%02d %02d:%02d" % (c["y"], c["m"], c["d"], c["hour"], c["minute"])
            ok = (r["year"] == c["ey"] and r["month"] == c["em"] and r["day"] == c["ed"] and r["hour"] == c["eh"])
            if ok:
                ref_ok += 1
            else:
                check("JS 기준표 " + tag, False, "%s vs %s·%s·%s·%s (%s)" % (r, c["ey"], c["em"], c["ed"], c["eh"], c["src"]))
        check("JS 만세력 기준표 %d건 × 4항목 = %d/%d 일치" % (len(cases), ref_ok * 4, len(cases) * 4), ref_ok == len(cases), "%d/%d" % (ref_ok, len(cases)))
        terms = [{"y": y, "deg": deg, "am": am, "ad": ad, "exp": exp} for (nm, y, deg, am, ad, exp) in VS.TERM_REFERENCE]
        js_terms = epage.evaluate(
            "(ts) => ts.map(t => { const ms = Saju.findSolarTermUTC(t.y, t.deg, t.am, t.ad);"
            " return new Date(ms + 9*3600*1000).toISOString().slice(0, 16).replace('T', ' '); })", terms)
        term_ok = 0
        max_err = 0.0
        for t, got in zip(terms, js_terms):
            g = datetime.datetime.strptime(got, "%Y-%m-%d %H:%M").replace(tzinfo=KST)
            e = datetime.datetime.strptime(t["exp"], "%Y-%m-%d %H:%M").replace(tzinfo=KST)
            err = abs((g - e).total_seconds()) / 60.0
            max_err = max(max_err, err)
            if err <= 10.0:
                term_ok += 1
            else:
                check("JS 절입 " + t["exp"], False, "%s vs %s (%.1f분)" % (got, t["exp"], err))
        check("JS 절입 시각 %d/%d건 ±10분 이내 (최대 %.1f분)" % (term_ok, len(terms), max_err), term_ok == len(terms), max_err)
        j = epage.evaluate(
            "() => ({y1990: Saju.computePillars({y:1990,m:5,d:15,hour:14,minute:0}),"
            " y2027a: Saju.computePillars({y:2027,m:2,d:4,hour:9,minute:0}),"
            " y2027b: Saju.computePillars({y:2027,m:2,d:4,hour:12,minute:0}),"
            " y2020: Saju.computePillars({y:2020,m:1,d:1,hour:null,minute:0})})")
        check("JS 1990-05-15 14시 = 경오 신사 경진 계미", [j["y1990"]["year"]["hanja"], j["y1990"]["month"]["hanja"], j["y1990"]["day"]["hanja"], j["y1990"]["hour"]["hanja"]] == ["庚午", "辛巳", "庚辰", "癸未"], j["y1990"])
        check("JS 2027-02-04 09시 = 병오년 신축월 + 입춘 전 안내 플래그", j["y2027a"]["year"]["hanja"] == "丙午" and j["y2027a"]["month"]["hanja"] == "辛丑" and j["y2027a"]["beforeIpchun"] is True, j["y2027a"]["year"])
        check("JS 2027-02-04 12시 = 정미년 임인월", j["y2027b"]["year"]["hanja"] == "丁未" and j["y2027b"]["month"]["hanja"] == "壬寅" and j["y2027b"]["beforeIpchun"] is False, j["y2027b"]["month"])
        check("JS 시 모름 = 여섯 글자", j["y2020"]["hour"] is None and j["y2020"]["elements"]["total"] == 6, j["y2020"]["elements"])
        ectx.close()

        # =====================================================================
        # B) 모바일 390×844
        # =====================================================================
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, has_touch=True, is_mobile=True, accept_downloads=True)
        try:
            mctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=base)
        except Exception:
            pass
        page = mctx.new_page()
        mb = {"console": [], "pageerrors": [], "external": [], "base": base}
        attach(page, mb)
        page.goto(url)
        page.wait_for_function("() => !!(window.Saju && window.FORTUNE_DATA && window.__fortune)")
        page.wait_for_timeout(200)

        # 첫 화면
        check("모바일: h1 제목", "2027 정미년" in txt(page, "h1") and "신년운세" in txt(page, "h1"), txt(page, "h1"))
        check("모바일: 탭 4개", page.locator(".tab").count() == 4, page.locator(".tab").count())
        check("모바일: 초기 결과 숨김", page.locator("#fortune-result").is_hidden(), "")
        check("모바일: 연도 선택지 24시간 + 모름", page.locator("#in-hour option").count() == 25, page.locator("#in-hour option").count())
        check_overflow(page, "모바일 첫 화면")

        # 폼 검증
        page.click("#btn-fortune")
        page.wait_for_timeout(150)
        check("모바일: 빈 생년월일 제출 → 오류 메시지", page.locator("#form-msg").is_visible() and "생년월일" in txt(page, "#form-msg"), txt(page, "#form-msg"))

        # --- 내 운세: 1990-05-15 14시, 닉네임 윤수
        page.fill("#in-name", "윤수")
        page.fill("#in-birth", "1990-05-15")
        page.select_option("#in-hour", "14")
        page.select_option("#in-gender", "m")
        page.click("#btn-fortune")
        page.wait_for_timeout(400)
        check("모바일: 제출 후 결과 표시", page.locator("#fortune-result").is_visible(), "")
        res_title = txt(page, "#res-title")
        check("모바일: 결과 제목에 닉네임", "윤수님의 2027 정미년" in res_title, res_title)
        zb = txt(page, "#res-zodiac")
        check("모바일: 띠 배지 = 午 말띠", "午" in zb and "말띠" in zb, zb)
        pil = txt(page, "#res-pillars").replace("\n", " ")
        check("모바일: 사주 4기둥 庚午 辛巳 庚辰 癸未", all(x in pil for x in ["庚午", "辛巳", "庚辰", "癸未"]) and "연주" in pil and "시주" in pil, pil)
        check("모바일: 일주 강조 표시", page.locator('.pillar[data-pillar="일주"].is-me').count() == 1, "")
        check("모바일: 월주 안내(입하 절입 이후 · 다음 절 망종)", "입하 절입 이후" in txt(page, "#res-pillar-note") and "다음 절은 망종" in txt(page, "#res-pillar-note"), txt(page, "#res-pillar-note"))
        check("모바일: 결과 리드에 일간 庚(金)", "庚(金)" in txt(page, "#res-lead"), txt(page, "#res-lead"))
        elem_rows = page.locator("#res-elements .elem-row")
        check("모바일: 오행 분포 5행", elem_rows.count() == 5, elem_rows.count())
        elem_txt = txt(page, "#res-elements")
        check("모바일: 오행 분포 값(金3·火2·土2·水1·木0)", all(x in elem_txt for x in ["3개", "2개", "1개", "0개"]) and "합계 8글자" in txt(page, "#elem-note"), elem_txt.replace("\n", " | ")[:200])
        check("모바일: 총운 점수 = %d" % expected_horse_total, txt(page, "#res-total") == str(expected_horse_total), txt(page, "#res-total"))
        check("모바일: 올해 키워드", horse and horse["keyword"] in txt(page, "#res-keyword"), txt(page, "#res-keyword"))
        subs_txt = txt(page, "#res-subs").replace("\n", " ")
        subs_ok = all(k in subs_txt and str(v) in subs_txt for k, v in expected_horse_subs.items())
        check("모바일: 세부 점수(재물 95·직장 97·건강 88·애정 95)", subs_ok, subs_txt)
        check("모바일: 일간 金 설명 문구", "일간이 金" in txt(page, "#res-dmline"), txt(page, "#res-dmline"))
        check("모바일: 주의 포인트 1줄", horse and horse["caution"] in txt(page, "#res-caution"), txt(page, "#res-caution"))
        lucky_txt = txt(page, "#res-lucky")
        check("모바일: 행운 아이템 4종(색·숫자·방향·이달 키워드)", all(x in lucky_txt for x in ["행운의 색", "행운의 숫자", "행운의 방향", "월의 키워드", "그린·청록", "동쪽"]), lucky_txt.replace("\n", " | "))
        num_expected = "%d · %d" % ((16 % 9) + 1, (((16 * 7 + 3) % 9) + 1))
        check("모바일: 행운의 숫자 = %s" % num_expected, num_expected in lucky_txt, lucky_txt.replace("\n", " | "))
        check("모바일: 8호 키트 판매 카드(12,900원 · 래피드 Qaato 링크)", page.locator("#kit8-card").count() == 1 and "12,900원" in txt(page, "#kit8-card") and page.locator('#kit8-card a[href="https://www.latpeed.com/products/Qaato"]').count() == 1 and "출시 예정" not in txt(page, "#kit8-card"), "")
        km8 = page.locator('#kit8-card a[href="%s"]' % KMONG_KIT8)
        check("모바일: 8호 크몽 병행 버튼(#998021 · 13,000원 · 새 창 · noopener)", km8.count() == 1 and "13,000원" in txt(page, "#kit8-card") and "크몽에서도 받기" in txt(page, "#kit8-card") and km8.get_attribute("target") == "_blank" and "noopener" in (km8.get_attribute("rel") or ""), km8.count())
        check("모바일: 면책 문구 상시 표시", DISCLAIMER in txt(page, "#disclaimer"), txt(page, "#disclaimer")[:120])

        # 스크린샷 1: 모바일 결과
        scroll_to(page, "#fortune-result")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(PREVIEW, "mobile_result.png"))
        check_overflow(page, "모바일 결과 화면")

        # 결과 카드 PNG 저장
        with page.expect_download(timeout=8000) as dl_info:
            page.click("#btn-save-card")
        dl = dl_info.value
        card_path = os.path.join(HERE, "verify_card_mobile.png")
        dl.save_as(card_path)
        meta = page.evaluate("() => window.__fortuneLastCard")
        im = Image.open(card_path)
        check("모바일: 결과 카드 PNG 다운로드 (%s)" % dl.suggested_filename, dl.suggested_filename.endswith(".png") and dl.suggested_filename.startswith("2027_신년운세_"), dl.suggested_filename)
        check("모바일: 결과 카드 PNG 1080×1350 · 50KB 이상", im.size == (1080, 1350) and os.path.getsize(card_path) > 50000, "%s %d B" % (im.size, os.path.getsize(card_path)))
        check("모바일: window.__fortuneLastCard 메타", meta and meta["w"] == 1080 and meta["h"] == 1350 and meta["bytes"] > 100000, meta)

        # 복사해서 카톡 공유
        page.click("#btn-copy")
        page.wait_for_timeout(500)
        check("모바일: 복사 완료 메시지", "복사했어요" in txt(page, "#copy-msg"), txt(page, "#copy-msg"))
        try:
            clip = page.evaluate("() => navigator.clipboard.readText()")
        except Exception as e:
            clip = ""
            print("   (clipboard read 실패:", e, ")")
        check("모바일: 클립보드에 공유 문구", "2027 정미년 신년운세" in clip and "말띠" in clip and WEBAPP in clip, clip[:120])

        # --- 입춘 경계: 2027-01-20 → 2026 병오년(말띠) 안내
        page.fill("#in-birth", "2027-01-20")
        page.select_option("#in-hour", "unknown")
        page.click("#btn-fortune")
        page.wait_for_timeout(300)
        check("모바일: 2027-01-20 입춘 전 → 병오년 말띠 + 안내", "말띠" in txt(page, "#res-zodiac") and "입춘" in txt(page, "#res-lead") and "전년 기준" in txt(page, "#res-lead"), txt(page, "#res-lead"))
        check("모바일: 시간 모름 → 시주 자리 '모름' · 6글자", page.locator('.pillar[data-pillar="시주"].is-empty').count() == 1 and "합계 6글자" in txt(page, "#elem-note"), txt(page, "#elem-note"))
        page.fill("#in-birth", "2027-02-04")
        page.select_option("#in-hour", "12")
        page.click("#btn-fortune")
        page.wait_for_timeout(300)
        check("모바일: 2027-02-04 12시 입춘 후 → 정미년 양띠", "양" in txt(page, "#res-zodiac") and "양띠" in txt(page, "#res-zodiac"), txt(page, "#res-zodiac"))

        # --- 탭 2: 12띠
        page.click("#tab-zodiac")
        page.wait_for_timeout(200)
        check("모바일: 12띠 탭 열림", page.locator("#panel-zodiac").is_visible() and page.locator("#panel-fortune").is_hidden(), "")
        check("모바일: 12띠 카드 12개", page.locator("#zodiac-grid .z-card").count() == 12, page.locator("#zodiac-grid .z-card").count())
        ztext = txt(page, "#zodiac-grid")
        check("모바일: 12띠 카드에 쥐~돼지 전부", all(n in ztext for n in ["쥐띠", "소띠", "호랑이띠", "토끼띠", "용띠", "뱀띠", "말띠", "양띠", "원숭이띠", "닭띠", "개띠", "돼지띠"]), "")
        page.click('#zodiac-grid .z-card[data-zodiac="말"]')
        page.wait_for_timeout(250)
        check("모바일: 말띠 상세 열림", page.locator("#zodiac-detail").is_visible() and "말띠" in txt(page, "#zd-title") and "午馬" in txt(page, "#zd-title"), txt(page, "#zd-title"))
        check("모바일: 말띠 총운 %d" % horse["total"], txt(page, "#zd-score").startswith(str(horse["total"])), txt(page, "#zd-score"))
        check("모바일: 상·하반기 흐름", "상반기 흐름" in txt(page, "#zd-halves") and "하반기 흐름" in txt(page, "#zd-halves") and "새로운 시작과 계약" in txt(page, "#zd-halves"), txt(page, "#zd-halves")[:150])
        check("모바일: 상세 월별 그래프 12개", page.locator("#zd-chart .mbar").count() == 12, page.locator("#zd-chart .mbar").count())
        match_txt = txt(page, "#zd-match")
        check("모바일: 잘 맞는 띠(양) · 좋은 달(7월) · 행운", "양" in match_txt and "7월" in match_txt and horse["lucky"]["color"] in match_txt, match_txt[:160])
        check("모바일: 조심할 달(1월, 12월)", "1월" in txt(page, "#zd-caution") and "12월" in txt(page, "#zd-caution"), txt(page, "#zd-caution")[:120])
        scroll_to(page, "#zodiac-detail", 0)
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(PREVIEW, "mobile_zodiac.png"))
        check_overflow(page, "모바일 12띠 탭")

        # --- 탭 3: 월별 흐름
        page.click("#tab-monthly")
        page.wait_for_timeout(250)
        check("모바일: 월별 탭 열림 · 그래프 12개", page.locator("#panel-monthly").is_visible() and page.locator("#monthly-chart .mbar").count() == 12, page.locator("#monthly-chart .mbar").count())
        page.select_option("#month-zodiac", str([z["name"] for z in zlist].index("말")))
        page.wait_for_timeout(250)
        bars = page.evaluate("() => Array.from(document.querySelectorAll('#monthly-chart .mbar .m-val')).map(e => parseInt(e.textContent, 10))")
        check("모바일: 말띠 월별 점수 = 데이터와 일치", bars == [m["score"] for m in horse["monthly"]], bars)
        rows_txt = txt(page, "#monthly-rows")
        check("모바일: 월별 12행 + 7월 丁未월", page.locator("#monthly-rows .mrow").count() == 12 and "7월" in rows_txt and "丁未월" in rows_txt and "휴식과 회복" in rows_txt, rows_txt[:160])
        check("모바일: 7월 한 줄 팁(휴식·충)", "잠과 수분을 챙기고" in rows_txt and "한 박자 늦추세요" in rows_txt, "")
        gz = txt(page, "#month-ganzhi-strip")
        check("모바일: 2027 월건 12개(辛丑~壬子)", page.locator("#month-ganzhi-strip .gz-chip").count() == 12 and "辛丑" in gz and "壬子" in gz and "丁未" in gz, gz.replace("\n", " ")[:150])
        check_overflow(page, "모바일 월별 탭")

        # --- 탭 4: 궁합
        page.click("#tab-love")
        page.wait_for_timeout(200)
        check("모바일: 궁합·타로 탭 열림", page.locator("#panel-love").is_visible(), "")
        page.fill("#love-name-a", "윤수")
        page.fill("#love-name-b", "짝꿍")
        page.fill("#love-birth-a", "1990-05-15")
        page.click("#btn-love")
        page.wait_for_timeout(150)
        check("모바일: 궁합 빈 입력 → 오류 메시지", page.locator("#love-msg").is_visible() and "생년월일" in txt(page, "#love-msg"), txt(page, "#love-msg"))
        page.fill("#love-birth-b", "1991-07-01")
        page.click("#btn-love")
        page.wait_for_timeout(300)
        lr = txt(page, "#love-result")
        check("모바일: 궁합 결과 표시(말띠 × 양띠 = 육합)", page.locator("#love-result").is_visible() and "말띠" in lr and "양띠" in lr and "육합" in lr, lr.replace("\n", " ")[:200])
        check("모바일: 궁합 점수·막대 2개", page.locator("#love-result .love-bar").count() == 2 and page.locator("#love-result .love-score").count() == 1 and "2027 조언" in lr, "")
        love_score = int(page.locator("#love-result .love-score").inner_text().split("\n")[0].strip())
        check("모바일: 궁합 점수 범위(70~96)", 70 <= love_score <= 96, love_score)

        # --- 타로
        page.wait_for_function("() => document.querySelector('#tarot-back').innerHTML.length > 100")
        check("모바일: 타로 뒷면 SVG 표시", "svg" in page.locator("#tarot-back").inner_html(), "")
        check("모바일: 타로 초기 상태(뒤집히지 않음)", "is-flipped" not in (page.get_attribute("#tarot-flip", "class") or ""), page.get_attribute("#tarot-flip", "class"))
        page.click("#tarot-flip")
        page.wait_for_timeout(900)
        check("모바일: 타로 클릭 → 뒤집힘", "is-flipped" in (page.get_attribute("#tarot-flip", "class") or "") and page.get_attribute("#tarot-flip", "aria-pressed") == "true", page.get_attribute("#tarot-flip", "class"))
        tinfo = txt(page, "#tarot-info")
        check("모바일: 타로 앞면 SVG + 카드 이름 + 조언", "svg" in page.locator("#tarot-front").inner_html() and "오늘의 키워드" in tinfo and len(tinfo) > 20, tinfo.replace("\n", " ")[:160])
        stored = json.loads(page.evaluate("() => localStorage.getItem('fortune2027_tarot_v1')"))
        today = datetime.datetime.now(KST).strftime("%Y-%m-%d")
        check("모바일: 타로 로컬스토리지 저장(오늘 날짜)", stored.get("date") == today and isinstance(stored.get("index"), int), stored)
        first_name = page.locator("#tarot-info .tarot-name").inner_text()
        page.click("#tarot-flip")
        page.wait_for_timeout(400)
        check("모바일: 하루 1장 — 다시 눌러도 같은 카드", page.locator("#tarot-info .tarot-name").inner_text() == first_name, "")
        scroll_to(page, "#tarot-card")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(PREVIEW, "mobile_tarot.png"))
        check_overflow(page, "모바일 궁합·타로 탭")
        page.reload()
        page.wait_for_function("() => !!(window.Saju && window.FORTUNE_DATA && window.__fortune)")
        page.wait_for_timeout(500)
        check("모바일: 새로고침 후에도 오늘 타로 유지", "is-flipped" in (page.get_attribute("#tarot-flip", "class") or "") and page.locator("#tarot-info .tarot-name").inner_text() == first_name, page.locator("#tarot-info .tarot-name").inner_text())
        check("모바일: 새로고침 후에도 입력값 유지(닉네임)", page.input_value("#in-name") == "윤수", page.input_value("#in-name"))

        # 링크 검사
        hrefs = page.evaluate("() => Array.from(document.querySelectorAll('a[href^=\"http\"]')).map(a => a.href)")
        ext = [h for h in hrefs if h not in ALLOWED]
        check("모바일: 외부 링크는 허용 목록만 (크로스링크 5 · 래피드 3 · 크몽 1)", not ext and all(a in hrefs for a in APPS) and all(l in hrefs for l in LATPEED) and KMONG_KIT8 in hrefs, ext)
        body_text = page.inner_text("body")
        found_forb = [w for w in FORBIDDEN if w in body_text]
        check("모바일: 과장·보장 문구 0건", not found_forb, found_forb)
        check("모바일: 안내 주석 슬롯 존재(애드센스·쿠팡)", "ADSENSE-SLOT" in page.content() and "COUPANG-SLOT" in page.content(), "")
        check("모바일: 외부 요청 0건", len(mb["external"]) == 0, mb["external"][:5])
        check("모바일: 콘솔 오류 0건", len(mb["console"]) == 0, mb["console"][:5])
        check("모바일: pageerror 0건", len(mb["pageerrors"]) == 0, mb["pageerrors"][:5])
        mctx.close()

        # =====================================================================
        # C) 데스크톱 1280×800
        # =====================================================================
        dctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
        page = dctx.new_page()
        db = {"console": [], "pageerrors": [], "external": [], "base": base}
        attach(page, db)
        page.goto(url)
        page.wait_for_function("() => !!(window.Saju && window.FORTUNE_DATA && window.__fortune)")
        page.wait_for_timeout(300)
        check("데스크톱: hero 제목", "2027 정미년" in txt(page, "h1"), txt(page, "h1"))
        check_overflow(page, "데스크톱 첫 화면")
        page.screenshot(path=os.path.join(PREVIEW, "desktop_home.png"))

        # SEO 메타
        meta = page.evaluate("""() => ({
            title: document.title,
            desc: (document.querySelector('meta[name=description]') || {}).content || '',
            canonical: (document.querySelector('link[rel=canonical]') || {}).href || '',
            ogTitle: (document.querySelector('meta[property="og:title"]') || {}).content || '',
            ogImage: (document.querySelector('meta[property="og:image"]') || {}).content || '',
            tw: (document.querySelector('meta[name="twitter:card"]') || {}).content || '',
            robots: (document.querySelector('meta[name=robots]') || {}).content || '',
            gsc: (document.querySelector('meta[name="google-site-verification"]') || {}).content || '',
            ld: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(s => s.textContent).join('')
        })""")
        check("데스크톱: title에 2027 정미년·신년운세", "2027 정미년" in meta["title"] and "신년운세" in meta["title"], meta["title"])
        check("데스크톱: meta description 80자 이상", len(meta["desc"]) >= 80, len(meta["desc"]))
        check("데스크톱: canonical URL", meta["canonical"] == WEBAPP, meta["canonical"])
        check("데스크톱: og:title · twitter:card", bool(meta["ogTitle"]) and meta["tw"] in ("summary", "summary_large_image"), meta["tw"])
        check("데스크톱: robots index,follow", meta["robots"] == "index,follow", meta["robots"])
        check("데스크톱: google-site-verification 메타", meta["gsc"] == "mv__CUnzqFUcFL1ciuEWTpu5w4YwCf8nHWPSEFSsvF4", meta["gsc"])
        check("데스크톱: google275d23a89fcadc84.html 파일", os.path.exists(os.path.join(BASE, "google275d23a89fcadc84.html")), "")
        check("데스크톱: JSON-LD WebApplication + FAQPage(6문)", '"WebApplication"' in meta["ld"] and '"FAQPage"' in meta["ld"] and meta["ld"].count('"Question"') == 6, meta["ld"].count('"Question"'))
        ld_json = json.loads(meta["ld"])
        check("데스크톱: JSON-LD 파싱 OK · @graph 2개", isinstance(ld_json, dict) and len(ld_json.get("@graph", [])) == 2, "")

        # robots / sitemap / .nojekyll
        rob = urllib.request.urlopen(base + "/robots.txt").read().decode("utf-8")
        sm = urllib.request.urlopen(base + "/sitemap.xml").read().decode("utf-8")
        check("데스크톱: robots.txt Sitemap URL", "Sitemap: " + WEBAPP + "sitemap.xml" in rob and "Allow: /" in rob, rob)
        check("데스크톱: sitemap.xml URL", "<loc>" + WEBAPP + "</loc>" in sm and "<urlset" in sm, sm[:120])
        check("데스크톱: .nojekyll 존재", os.path.exists(os.path.join(BASE, ".nojekyll")), "")
        check("데스크톱: FAQ details 6개", page.locator("#faq-list details").count() == 6, page.locator("#faq-list details").count())
        check("데스크톱: 크로스링크 5종·래피드 3종·크몽 1종 표시", all(page.locator('a[href="%s"]' % a).count() >= 1 for a in APPS + LATPEED + [KMONG_KIT8]), "")

        # 데스크톱에서도 내 운세 동작
        page.fill("#in-birth", "1984-02-05")
        page.select_option("#in-hour", "1")
        page.click("#btn-fortune")
        page.wait_for_timeout(300)
        check("데스크톱: 1984-02-05 01시 입춘 후 → 갑자년 쥐띠", "쥐띠" in txt(page, "#res-zodiac") and "甲子" in txt(page, "#res-pillars"), txt(page, "#res-zodiac"))
        page.click("#tab-zodiac")
        page.wait_for_timeout(150)
        page.click('#zodiac-grid .z-card[data-zodiac="양"]')
        page.wait_for_timeout(200)
        check("데스크톱: 양띠 상세 = 총운 %d" % sheep["total"], txt(page, "#zd-score").startswith(str(sheep["total"])) and "본명년" in txt(page, "#zd-meta"), txt(page, "#zd-score") + " / " + txt(page, "#zd-meta"))
        check_overflow(page, "데스크톱 12띠 탭")
        check("데스크톱: 외부 요청 0건", len(db["external"]) == 0, db["external"][:5])
        check("데스크톱: 콘솔 오류 0건", len(db["console"]) == 0, db["console"][:5])
        check("데스크톱: pageerror 0건", len(db["pageerrors"]) == 0, db["pageerrors"][:5])
        dctx.close()
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print("=" * 72)
    print("e2e_verify: %d/%d 통과" % (passed, total))
    out = {"passed": passed, "total": total, "all_ok": passed == total,
           "failures": [{"name": n, "detail": str(d)[:300]} for n, ok, d in results if not ok]}
    with open(os.path.join(HERE, "e2e_verify_result.json"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())
