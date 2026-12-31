#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
라이브 배포 검증 — https://foreverha13-hub.github.io/fortune-2027/

- HTTP 200 (index.html · styles.css · saju.js · fortune-data.js · app.js · robots.txt · sitemap.xml ·
  google275d23a89fcadc84.html · .nojekyll)
- 라이브 HTML: GSC 소유확인 메타·canonical·Qaato 링크 포함
- Playwright 모바일(390×844) · 데스크톱(1280×800): 폼 → 사주 4기둥·오행 분포·총운 · 12띠 탭 ·
  #kit8-card 판매 카드(12,900원 · 래피드 Qaato 링크 클릭 대상 일치) · 외부 요청 0 · 콘솔/페이지 오류 0
- 래피드 8호 Qaato URL HTTP 200
- 스크린샷: live_mobile.png · live_desktop.png · live_mobile_kit.png

실행:
  LD_LIBRARY_PATH=/workspace/.syslibs/usr/lib/x86_64-linux-gnu:/workspace/.syslibs/lib/x86_64-linux-gnu \
  PYTHONPATH=/workspace/.pylib python3 tests/live_verify.py
"""
import os
import sys
import urllib.request

from playwright.sync_api import sync_playwright

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = "https://foreverha13-hub.github.io/fortune-2027/"
QAATO = "https://www.latpeed.com/products/Qaato"
KMONG_KIT8 = "https://kmong.com/gig/998021"
GSC_META = "mv__CUnzqFUcFL1ciuEWTpu5w4YwCf8nHWPSEFSsvF4"
GSC_FILE = "google275d23a89fcadc84.html"
DISCLAIMER = "전통 명리·12띠를 활용한 재미·참고용 콘텐츠이며, 투자·의료·법률·진로 등의 과학적·전문적 조언을 대체하지 않습니다."
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("  PASS  " if cond else "  FAIL  ") + name + ("  [OK]" if cond else "  → " + str(detail)[:400]))
    return bool(cond)


def http(url, ua=UA):
    req = urllib.request.Request(url, headers={"User-Agent": ua})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.geturl(), r.read()


def txt(page, sel):
    return page.inner_text(sel).strip()


def scroll_to(page, sel, extra=10):
    page.evaluate(
        "(a) => { const el = document.querySelector(a[0]); if (!el) return;"
        "const head = document.querySelector('.site-head'); const off = (head ? head.getBoundingClientRect().height : 0) + a[1];"
        "const y = el.getBoundingClientRect().top + window.pageYOffset - off;"
        "window.scrollTo({top: Math.max(0, y), left: 0, behavior: 'instant'}); }", [sel, extra])
    page.wait_for_timeout(250)


def attach(page, bucket):
    page.on("console", lambda m: bucket["console"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: bucket["pageerrors"].append(str(e)))
    page.on("request", lambda r: bucket["external"].append(r.url)
            if not (r.url.startswith(LIVE) or r.url.startswith("data:") or r.url.startswith("blob:")) else None)


def main():
    # 1) 정적 파일 HTTP 200
    for path in ["", "index.html", "styles.css", "saju.js", "fortune-data.js", "app.js",
                 "robots.txt", "sitemap.xml", GSC_FILE, ".nojekyll"]:
        try:
            st, final, body = http(LIVE + path)
            ok = st == 200 and (len(body) > 0 or path == ".nojekyll")
            check("HTTP 200 %s%s" % (LIVE, path), ok, "%s %s" % (st, final))
        except Exception as e:  # noqa
            check("HTTP 200 %s%s" % (LIVE, path), False, e)

    try:
        st, final, body = http(LIVE)
        html = body.decode("utf-8", "ignore")
        check("라이브 HTML: title 2027 정미년 신년운세", "<title>2027 정미년" in html, "")
        check("라이브 HTML: GSC 소유확인 메타", ('name="google-site-verification" content="%s"' % GSC_META) in html, "")
        check("라이브 HTML: canonical URL", '<link rel="canonical" href="%s">' % LIVE in html, "")
        check("라이브 HTML: #kit8-card Qaato 링크", ('href="%s"' % QAATO) in html, "")
        check("라이브 HTML: #kit8-card 크몽 병행 링크(#998021)", ('href="%s"' % KMONG_KIT8) in html, "")
        check("라이브 HTML: 면책 문구", DISCLAIMER in html, "")
    except Exception as e:  # noqa
        check("라이브 HTML 확인", False, e)

    try:
        st, final, body = http(LIVE + GSC_FILE)
        check("GSC 확인 파일 내용", st == 200 and ("google-site-verification: " + GSC_FILE) in body.decode("utf-8", "ignore"), body[:120])
    except Exception as e:  # noqa
        check("GSC 확인 파일 내용", False, e)

    try:
        st, final, body = http(LIVE + "sitemap.xml")
        sm = body.decode("utf-8", "ignore")
        check("사이트맵 URL 포함", st == 200 and ("<loc>%s</loc>" % LIVE) in sm, sm[:160])
    except Exception as e:  # noqa
        check("사이트맵 URL 포함", False, e)

    # 2) 래피드 8호 Qaato HTTP 200
    try:
        st, final, body = http(QAATO)
        check("래피드 8호 Qaato HTTP 200", st == 200 and "2027 정미년 사주 오행 워크북 PDF 키트" in body.decode("utf-8", "ignore"), st)
    except Exception as e:  # noqa
        check("래피드 8호 Qaato HTTP 200", False, e)

    # 3) Playwright 라이브
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # --- 모바일
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, has_touch=True, is_mobile=True)
        page = mctx.new_page()
        mb = {"console": [], "pageerrors": [], "external": []}
        attach(page, mb)
        page.goto(LIVE, wait_until="load")
        page.wait_for_function("() => !!(window.Saju && window.FORTUNE_DATA && window.__fortune)")
        page.wait_for_timeout(400)

        check("라이브 모바일: h1 제목", "2027 정미년" in txt(page, "h1") and "신년운세" in txt(page, "h1"), txt(page, "h1"))
        page.fill("#in-name", "윤수")
        page.fill("#in-birth", "1990-05-15")
        page.select_option("#in-hour", "14")
        page.click("#btn-fortune")
        page.wait_for_timeout(500)
        check("라이브 모바일: 결과 표시", page.locator("#fortune-result").is_visible(), "")
        pil = txt(page, "#res-pillars").replace("\n", " ")
        check("라이브 모바일: 사주 4기둥 庚午 辛巳 庚辰 癸未", all(x in pil for x in ["庚午", "辛巳", "庚辰", "癸未"]), pil)
        check("라이브 모바일: 띠 배지 말띠", "말띠" in txt(page, "#res-zodiac"), txt(page, "#res-zodiac"))
        check("라이브 모바일: 오행 분포 5행", page.locator("#res-elements .elem-row").count() == 5, page.locator("#res-elements .elem-row").count())
        check("라이브 모바일: 총운 점수 숫자", txt(page, "#res-total").isdigit(), txt(page, "#res-total"))

        kit = txt(page, "#kit8-card")
        check("라이브 모바일: #kit8-card 판매 카드(12,900원·지금 바로 받기)", "12,900원" in kit and "지금 바로 받기" in kit and "출시 예정" not in kit, kit.replace("\n", " | ")[:200])
        href = page.get_attribute("#kit8-card a", "href")
        check("라이브 모바일: #kit8-card 링크 클릭 대상 = Qaato", href == QAATO, href)
        check("라이브 모바일: #kit8-card 링크 target=_blank · rel noopener", page.get_attribute("#kit8-card a", "target") == "_blank" and "noopener" in (page.get_attribute("#kit8-card a", "rel") or ""), "")
        km8 = page.locator('#kit8-card a[href="%s"]' % KMONG_KIT8)
        check("라이브 모바일: #kit8-card 크몽 병행 버튼(#998021 · 13,000원 · 새 창)", km8.count() == 1 and "13,000원" in kit and "크몽에서도 받기" in kit and km8.get_attribute("target") == "_blank" and "noopener" in (km8.get_attribute("rel") or ""), km8.count())
        check("라이브 모바일: 면책 문구 상시 표시", DISCLAIMER in txt(page, "#disclaimer"), txt(page, "#disclaimer")[:80])

        page.click("#tab-zodiac"); page.wait_for_timeout(300)
        check("라이브 모바일: 12띠 카드 12개", page.locator("#zodiac-grid .z-card").count() == 12, page.locator("#zodiac-grid .z-card").count())
        page.click("#tab-fortune"); page.wait_for_timeout(200)

        scroll_to(page, "#fortune-result")
        page.screenshot(path=os.path.join(BASE, "live_mobile.png"))
        scroll_to(page, "#kit8-card")
        page.screenshot(path=os.path.join(BASE, "live_mobile_kit.png"))

        sw = page.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
        iw = page.evaluate("() => window.innerWidth")
        check("라이브 모바일: 가로 넘침 없음", sw <= iw + 1, "sw=%s iw=%s" % (sw, iw))
        check("라이브 모바일: 콘솔 오류 0", len(mb["console"]) == 0, mb["console"][:3])
        check("라이브 모바일: pageerror 0", len(mb["pageerrors"]) == 0, mb["pageerrors"][:3])
        check("라이브 모바일: 외부 요청 0", len(mb["external"]) == 0, mb["external"][:3])
        mctx.close()

        # --- 데스크톱
        dctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
        dp = dctx.new_page()
        db = {"console": [], "pageerrors": [], "external": []}
        attach(dp, db)
        dp.goto(LIVE, wait_until="load")
        dp.wait_for_function("() => !!(window.Saju && window.FORTUNE_DATA && window.__fortune)")
        dp.wait_for_timeout(400)
        dp.fill("#in-name", "윤수")
        dp.fill("#in-birth", "1990-05-15")
        dp.select_option("#in-hour", "14")
        dp.click("#btn-fortune")
        dp.wait_for_timeout(500)
        check("라이브 데스크톱: 결과 표시 · 총운", dp.locator("#fortune-result").is_visible() and txt(dp, "#res-total").isdigit(), txt(dp, "#res-total"))
        check("라이브 데스크톱: #kit8-card 링크 Qaato", dp.get_attribute("#kit8-card a", "href") == QAATO, dp.get_attribute("#kit8-card a", "href"))
        check("라이브 데스크톱: #kit8-card 크몽 병행 링크 #998021", dp.locator('#kit8-card a[href="%s"]' % KMONG_KIT8).count() == 1, "")
        scroll_to(dp, "#fortune-result", extra=20)
        dp.screenshot(path=os.path.join(BASE, "live_desktop.png"))
        sw = dp.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
        iw = dp.evaluate("() => window.innerWidth")
        check("라이브 데스크톱: 가로 넘침 없음", sw <= iw + 1, "sw=%s iw=%s" % (sw, iw))
        check("라이브 데스크톱: 콘솔 오류 0", len(db["console"]) == 0, db["console"][:3])
        check("라이브 데스크톱: pageerror 0", len(db["pageerrors"]) == 0, db["pageerrors"][:3])
        check("라이브 데스크톱: 외부 요청 0", len(db["external"]) == 0, db["external"][:3])
        dctx.close()
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print("\n=== 라이브 결과: %d / %d 통과 ===" % (passed, len(results)))
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
