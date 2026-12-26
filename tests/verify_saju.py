#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
사주 만세력·오행 엔진 독립 검산 (Python) — 2027 정미년 신년운세 웹앱

- saju.js 와 별개로 같은 규칙을 Python 으로 다시 구현해, 외부 만세력 기준표(REFERENCE, 37건)와 대조한다.
- 기준표 출처: sajuchord.com 월별 만세력(2027-01·2027-02·2025-02·1984-02·1955-06·1964-08·1975-11·1997-07·2012-06),
  datedb.net(2020-01-01), 밑줄사주(2024-01-01), DoLink(2000-01-01·1990-05-15·2026-11-26), Saju-Chord(2024-01-06·2026-11-02).
- 절입 시각은 한국천문연구원 발표값(KASI, sajuchord 표기) 14건과 ±10분 이내인지 확인한다.
- 브라우저(JS) 엔진도 같은 기준표로 tests/e2e_verify.py 가 다시 대조한다.

실행: python3 tests/verify_saju.py
"""
import datetime
import json
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "verify_saju_result.json")

STEMS = "甲乙丙丁戊己庚辛壬癸"
BRANCHES = "子丑寅卯辰巳午未申酉戌亥"
STEMS_KR = "갑을병정무기경신임계"
BRANCHES_KR = "자축인묘진사오미신유술해"
ELEMENTS = ["木", "火", "土", "金", "水"]
STEM_ELEM = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]
BRANCH_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4]
ZODIAC = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"]
KST = datetime.timezone(datetime.timedelta(hours=9))

# 12절: (이름, 태양 황경, 대략 월, 대략 일)
JIE = [("입춘", 315, 2, 4), ("경칩", 345, 3, 6), ("청명", 15, 4, 5), ("입하", 45, 5, 6),
       ("망종", 75, 6, 6), ("소서", 105, 7, 7), ("입추", 135, 8, 8), ("백로", 165, 9, 8),
       ("한로", 195, 10, 8), ("입동", 225, 11, 7), ("대설", 255, 12, 7), ("소한", 285, 1, 6)]
JIE_BRANCH = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1]


# ------------------------------------------------------------------ 천문 근사
def jd_from_dt(dt_utc):
    y, m = dt_utc.year, dt_utc.month
    d = dt_utc.day + (dt_utc.hour + dt_utc.minute / 60 + dt_utc.second / 3600) / 24
    if m <= 2:
        y -= 1
        m += 12
    a = y // 100
    b = 2 - a + a // 4
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + b - 1524.5


def dt_utc_from_jd(jd):
    z = int(jd + 0.5)
    f = jd + 0.5 - z
    alpha = int((z - 1867216.25) / 36524.25)
    a = z + 1 + alpha - alpha // 4
    b = a + 1524
    c = int((b - 122.1) / 365.25)
    d = int(365.25 * c)
    e = int((b - d) / 30.6001)
    day = b - d - int(30.6001 * e) + f
    month = e - 1 if e < 14 else e - 13
    year = c - 4716 if month > 2 else c - 4715
    di = int(day)
    secs = round((day - di) * 86400)
    return datetime.datetime(year, month, di, tzinfo=datetime.timezone.utc) + datetime.timedelta(seconds=secs)


def sun_lon(jd):
    t = (jd - 2451545.0) / 36525.0
    l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t
    mm = math.radians((357.52911 + 35999.05029 * t - 0.0001537 * t * t) % 360)
    c = ((1.914602 - 0.004817 * t - 0.000014 * t * t) * math.sin(mm)
         + (0.019993 - 0.000101 * t) * math.sin(2 * mm) + 0.000289 * math.sin(3 * mm))
    om = math.radians(125.04 - 1934.136 * t)
    return (l0 + c - 0.00569 - 0.00478 * math.sin(om)) % 360


def term_time(year, deg, approx_m, approx_d):
    jd = jd_from_dt(datetime.datetime(year, approx_m, approx_d, tzinfo=datetime.timezone.utc))
    for _ in range(80):
        diff = (deg - sun_lon(jd) + 180) % 360 - 180
        jd += diff / 0.9856
        if abs(diff) < 1e-8:
            break
    return dt_utc_from_jd(jd)


_JIE_CACHE = {}


def jie_list(saju_year):
    if saju_year not in _JIE_CACHE:
        out = []
        for k, (nm, deg, m, d) in enumerate(JIE):
            y = saju_year + 1 if k == 11 else saju_year
            out.append((nm, term_time(y, deg, m, d)))
        _JIE_CACHE[saju_year] = out
    return _JIE_CACHE[saju_year]


# ------------------------------------------------------------------ 사주 계산
def ganzhi(idx):
    return STEMS[idx % 10] + BRANCHES[idx % 12]


def compute(y, m, d, hour=None, minute=0):
    hh = 12 if hour is None else hour
    mm = 0 if hour is None else minute
    local = datetime.datetime(y, m, d, hh, mm, tzinfo=KST)
    utc = local.astimezone(datetime.timezone.utc)

    saju_year = y if utc >= jie_list(y)[0][1] else y - 1
    jie = jie_list(saju_year)
    year_idx = (saju_year - 4) % 60
    y_stem, y_branch = year_idx % 10, year_idx % 12

    month_k = 0
    for k in range(12):
        if utc >= jie[k][1]:
            month_k = k
    m_branch = JIE_BRANCH[month_k]
    first_stem = ((y_stem % 5) * 2 + 2) % 10
    m_stem = (first_stem + month_k) % 10
    month_idx = next(i for i in range(60) if i % 10 == m_stem and i % 12 == m_branch)

    day_num = (datetime.date(y, m, d) - datetime.date(2000, 1, 1)).days
    day_idx = (day_num + 54) % 60
    d_stem, d_branch = day_idx % 10, day_idx % 12

    hour_p = None
    if hour is not None:
        hb = ((hour + 1) % 24) // 2
        hs = (2 * (d_stem % 5) + hb) % 10
        hour_p = {"idx": next(i for i in range(60) if i % 10 == hs and i % 12 == hb),
                  "hanja": STEMS[hs] + BRANCHES[hb], "stem": hs, "branch": hb}

    counts = [0] * 5
    counts[STEM_ELEM[y_stem]] += 1
    counts[BRANCH_ELEM[y_branch]] += 1
    counts[STEM_ELEM[m_stem]] += 1
    counts[BRANCH_ELEM[m_branch]] += 1
    counts[STEM_ELEM[d_stem]] += 1
    counts[BRANCH_ELEM[d_branch]] += 1
    if hour_p:
        counts[STEM_ELEM[hour_p["stem"]]] += 1
        counts[BRANCH_ELEM[hour_p["branch"]]] += 1

    return {
        "saju_year": saju_year,
        "year": ganzhi(year_idx), "month": ganzhi(month_idx), "day": ganzhi(day_idx),
        "hour": hour_p["hanja"] if hour_p else None,
        "zodiac": ZODIAC[y_branch],
        "day_master": ELEMENTS[STEM_ELEM[d_stem]],
        "jie": jie[month_k][0],
        "counts": counts, "total": 8 if hour_p else 6,
    }


# ------------------------------------------------------------------ 독립 기준표
# (연, 월, 일, 시(모름=None), 연주, 월주, 일주, 시주(없으면 None), 출처)
REFERENCE = [
    (1955, 6, 1, 12, "乙未", "辛巳", "癸巳", "戊午", "sajuchord 1955-06"),
    (1955, 6, 6, 12, "乙未", "辛巳", "戊戌", "戊午", "sajuchord 1955-06 (망종 20:44 전)"),
    (1955, 6, 7, 0, "乙未", "壬午", "己亥", "甲子", "sajuchord 1955-06 (망종 후)"),
    (1964, 8, 1, 12, "甲辰", "辛未", "壬午", "丙午", "sajuchord 1964-08"),
    (1964, 8, 7, 12, "甲辰", "辛未", "戊子", "戊午", "sajuchord 1964-08 (입추 21:16 전)"),
    (1964, 8, 8, 12, "甲辰", "壬申", "己丑", "庚午", "sajuchord 1964-08 (입추 후)"),
    (1975, 11, 1, 12, "乙卯", "丙戌", "辛亥", "甲午", "sajuchord 1975-11"),
    (1975, 11, 8, 9, "乙卯", "丙戌", "戊午", "丁巳", "sajuchord 1975-11 (입동 10:03 전)"),
    (1975, 11, 8, 11, "乙卯", "丁亥", "戊午", "戊午", "sajuchord 1975-11 (입동 후)"),
    (1984, 2, 1, 12, "癸亥", "乙丑", "乙丑", "壬午", "sajuchord 1984-02"),
    (1984, 2, 4, 12, "癸亥", "乙丑", "戊辰", "戊午", "sajuchord 1984-02 (입춘 2/5 00:19 전)"),
    (1984, 2, 5, 1, "甲子", "丙寅", "己巳", "乙丑", "sajuchord 1984-02 (입춘 후)"),
    (1990, 5, 15, 14, "庚午", "辛巳", "庚辰", "癸未", "DoLink 예시 표"),
    (1997, 7, 1, 12, "丁丑", "丙午", "甲辰", "庚午", "sajuchord 1997-07"),
    (1997, 7, 7, 9, "丁丑", "丙午", "庚戌", "辛巳", "sajuchord 1997-07 (소서 10:49 전)"),
    (1997, 7, 7, 12, "丁丑", "丁未", "庚戌", "壬午", "sajuchord 1997-07 (소서 후)"),
    (2000, 1, 1, 12, "己卯", "丙子", "戊午", "戊午", "DoLink 예시 표 (2000-01-01=戊午日)"),
    (2012, 6, 1, 12, "壬辰", "乙巳", "癸巳", "戊午", "sajuchord 2012-06"),
    (2012, 6, 5, 14, "壬辰", "乙巳", "丁酉", "丁未", "sajuchord 2012-06 (망종 15:26 전)"),
    (2012, 6, 5, 16, "壬辰", "丙午", "丁酉", "戊申", "sajuchord 2012-06 (망종 후)"),
    (2020, 1, 1, 12, "己亥", "丙子", "癸卯", "戊午", "datedb.net 2020-01-01 (기해·병자·계묘)"),
    (2024, 1, 1, 12, "癸卯", "甲子", "甲子", "庚午", "밑줄사주 2024-01-01 (계묘·갑자·갑자)"),
    (2024, 1, 6, 6, "癸卯", "乙丑", "己巳", "丁卯", "sajuchord 2024-01 (소한 05:49 후)"),
    (2024, 1, 6, 3, "癸卯", "甲子", "己巳", "丙寅", "sajuchord 2024-01 (소한 전)"),
    (2025, 2, 1, 12, "甲辰", "丁丑", "辛丑", "甲午", "sajuchord 2025-02"),
    (2025, 2, 3, 22, "甲辰", "丁丑", "癸卯", "癸亥", "sajuchord 2025-02 (입춘 23:10 전)"),
    (2025, 2, 3, 23.5, "乙巳", "戊寅", "癸卯", "壬子", "sajuchord 2025-02 (입춘 23:10 후·자시)"),
    (2026, 11, 2, 12, "丙午", "戊戌", "庚辰", "壬午", "sajurok 2026-11-02 경진일 + 절기 계산"),
    (2026, 11, 26, 12, "丙午", "己亥", "甲辰", "庚午", "DoLink 2026-11-26 갑진일 + 절기 계산"),
    (2027, 1, 1, 12, "丙午", "庚子", "庚辰", "壬午", "sajuchord 2027-01"),
    (2027, 1, 5, 22, "丙午", "庚子", "甲申", "乙亥", "sajuchord 2027-01 (소한 23:10 전)"),
    (2027, 1, 5, 23.5, "丙午", "辛丑", "甲申", "甲子", "sajuchord 2027-01 (소한 23:10 후)"),
    (2027, 1, 20, 12, "丙午", "辛丑", "己亥", "庚午", "sajuchord 2027-01"),
    (2027, 2, 4, 9, "丙午", "辛丑", "甲寅", "己巳", "sajuchord 2027-02 (입춘 10:46 전)"),
    (2027, 2, 4, 12, "丁未", "壬寅", "甲寅", "庚午", "sajuchord 2027-02 (입춘 후)"),
    (2027, 2, 5, 12, "丁未", "壬寅", "乙卯", "壬午", "sajuchord 2027-02"),
]

# KASI 발표 절입 시각 (sajuchord 표기) — 오차 ±10분 이내 확인용
TERM_REFERENCE = [
    ("2027 입춘", 2027, 315, 2, 4, "2027-02-04 10:46"),
    ("2027 소한", 2027, 285, 1, 5, "2027-01-05 23:10"),
    ("2027 대한", 2027, 300, 1, 20, "2027-01-20 16:30"),
    ("2027 우수", 2027, 330, 2, 19, "2027-02-19 06:33"),
    ("2026 입춘", 2026, 315, 2, 4, "2026-02-04 05:02"),
    ("1984 입춘", 1984, 315, 2, 5, "1984-02-05 00:19"),
    ("2024 소한", 2024, 285, 1, 6, "2024-01-06 05:49"),
    ("2024 대한", 2024, 300, 1, 20, "2024-01-20 23:07"),
    ("2025 입춘", 2025, 315, 2, 3, "2025-02-03 23:10"),
    ("1955 망종", 1955, 75, 6, 6, "1955-06-06 20:44"),
    ("1964 입추", 1964, 135, 8, 7, "1964-08-07 21:16"),
    ("1975 입동", 1975, 225, 11, 8, "1975-11-08 10:03"),
    ("1997 소서", 1997, 105, 7, 7, "1997-07-07 10:49"),
    ("2012 망종", 2012, 75, 6, 5, "2012-06-05 15:26"),
]


def main():
    checks = []
    def chk(name, cond, detail=""):
        checks.append({"name": name, "ok": bool(cond), "detail": str(detail)[:120]})
        if not cond:
            print("FAIL", name, detail)

    # 1) 기준표 대조
    for (y, m, d, hf, ey, em, ed, eh, src) in REFERENCE:
        h = int(hf)
        mi = int(round((hf - h) * 60))
        r = compute(y, m, d, h, mi)
        tag = "%04d-%02d-%02d %02d:%02d" % (y, m, d, h, mi)
        chk("ref_%s_year" % tag, r["year"] == ey, "%s != %s (%s)" % (r["year"], ey, src))
        chk("ref_%s_month" % tag, r["month"] == em, "%s != %s (%s)" % (r["month"], em, src))
        chk("ref_%s_day" % tag, r["day"] == ed, "%s != %s (%s)" % (r["day"], ed, src))
        chk("ref_%s_hour" % tag, r["hour"] == eh, "%s != %s (%s)" % (r["hour"], eh, src))

    # 2) 절입 시각 오차 ±10분
    max_err = 0.0
    for (name, y, deg, am, ad, expect) in TERM_REFERENCE:
        got = term_time(y, deg, am, ad).astimezone(KST)
        exp = datetime.datetime.strptime(expect, "%Y-%m-%d %H:%M").replace(tzinfo=KST)
        err = abs((got - exp).total_seconds()) / 60.0
        max_err = max(max_err, err)
        chk("term_" + name, err <= 10.0, "계산 %s vs 발표 %s (%.1f분)" % (got.strftime("%Y-%m-%d %H:%M"), expect, err))

    # 3) 60갑자 순환·기준일
    base = compute(2000, 1, 1, None)
    chk("anchor_2000_01_01_muo", base["day"] == "戊午", base["day"])
    chk("anchor_2000_01_01_55th", next(i for i in range(60) if ganzhi(i) == "戊午") + 1 == 55, "")
    d0 = datetime.date(2027, 1, 1)
    seq = [compute(*(lambda t: (t.year, t.month, t.day))(d0 + datetime.timedelta(days=i)), None)["day"] for i in range(60)]
    chk("sixty_day_cycle_unique", len(set(seq)) == 60 and seq[0] == "庚辰" and seq[59] == "己卯", seq[0] + "~" + seq[59])
    chk("sixty_day_cycle_after_60", compute(2027, 1, 1, None)["day"] == compute(2027, 3, 2, None)["day"], "")
    # JDN 공식 독립 대조: (JDN + 49) mod 60 == 0-based index
    jdn_ok = True
    for i in range(0, 400, 7):
        dt = datetime.date(1960, 1, 1) + datetime.timedelta(days=i * 57)
        jdn = int(jd_from_dt(datetime.datetime(dt.year, dt.month, dt.day, 12, tzinfo=datetime.timezone.utc)) + 0.5)
        if ganzhi((jdn + 49) % 60) != compute(dt.year, dt.month, dt.day, None)["day"]:
            jdn_ok = False
    chk("jdn_formula_crosscheck", jdn_ok, "57일 간격 400건")

    # 4) 연주 기준
    for yy, exp in [(1950, "庚寅"), (1960, "庚子"), (1975, "乙卯"), (1984, "甲子"), (1997, "丁丑"), (2000, "庚辰"),
                    (2012, "壬辰"), (2020, "庚子"), (2024, "甲辰"), (2025, "乙巳"), (2026, "丙午"), (2027, "丁未")]:
        chk("year_%d_%s" % (yy, exp), compute(yy, 7, 1, None)["year"] == exp, compute(yy, 7, 1, None)["year"])
    chk("year_2027_dingwei_44th", next(i for i in range(60) if ganzhi(i) == "丁未") + 1 == 44, "")
    chk("zodiac_2027_sheep", compute(2027, 7, 1, None)["zodiac"] == "양", compute(2027, 7, 1, None)["zodiac"])

    # 5) 월간 오서둔(五鼠遁) — 5개 연간 그룹의 인월 시작 천간
    for y_stem, exp_first in [(0, "丙"), (5, "丙"), (1, "戊"), (6, "戊"), (2, "庚"), (7, "庚"), (3, "壬"), (8, "壬"), (4, "甲"), (9, "甲")]:
        chk("month_stem_rule_%d" % y_stem, STEMS[((y_stem % 5) * 2 + 2) % 10] == exp_first, exp_first)

    # 6) 입춘 경계 안내 플래그
    r = compute(2027, 2, 4, 9)
    chk("before_ipchun_2027_flag", r["saju_year"] == 2026 and r["year"] == "丙午", r["year"])
    r = compute(2027, 2, 4, 12)
    chk("after_ipchun_2027_flag", r["saju_year"] == 2027 and r["year"] == "丁未", r["year"])
    r = compute(1984, 2, 4, 20)
    chk("before_ipchun_1984_flag", r["year"] == "癸亥", r["year"])
    r = compute(1984, 2, 5, 2)
    chk("after_ipchun_1984_flag", r["year"] == "甲子", r["year"])

    # 7) 시주 자시·경계
    r = compute(2027, 1, 1, 23)
    chk("ja_si_branch_ja", r["hour"] == "丙子", r["hour"])
    r = compute(2027, 1, 1, 0)
    chk("ja_si_midnight_same_stem", r["hour"] == "丙子", r["hour"])
    r = compute(2027, 1, 1, 22)
    chk("hae_si_branch_hae", r["hour"] == "丁亥", r["hour"])
    chk("hour_unknown_six_chars", compute(2027, 1, 1, None)["total"] == 6 and compute(2027, 1, 1, 12)["total"] == 8, "")

    # 8) 오행 분포 합 = 글자 수
    for dt in [(1990, 5, 15, 14), (2027, 1, 1, None), (1984, 2, 5, 1), (2000, 1, 1, 12)]:
        r = compute(*dt)
        chk("elem_sum_%s" % (dt,), sum(r["counts"]) == r["total"], r["counts"])

    # 9) 2027년 월별 월건(15일 정오 기준)
    expect_months = ["辛丑", "壬寅", "癸卯", "甲辰", "乙巳", "丙午", "丁未", "戊申", "己酉", "庚戌", "辛亥", "壬子"]
    got_months = [compute(2027, m, 15, 12)["month"] for m in range(1, 13)]
    chk("monthly_2027_ganzhi", got_months == expect_months, got_months)

    # 10) 관계 함수(지지) — Python 독립 구현으로 확인
    def rel(a, b):
        i, j = BRANCHES.index(a), BRANCHES.index(b)
        if i == j:
            return "형" if a in "辰午酉亥" else "본명년"
        for nm in ["육합", "반합"]:
            pl = {"육합": ["子丑", "寅亥", "卯戌", "辰酉", "巳申", "午未"],
                  "반합": ["申子辰", "亥卯未", "寅午戌", "巳酉丑"]}[nm]
            if nm == "육합" and (a + b in pl or b + a in pl):
                return nm
            if nm == "반합" and any(a in g and b in g for g in pl):
                return nm
        for nm, pl in {"충": ["子午", "丑未", "寅申", "卯酉", "辰戌", "巳亥"],
                       "해": ["子未", "丑午", "寅巳", "卯辰", "申亥", "酉戌"]}.items():
            if a + b in pl or b + a in pl:
                return nm
        if set([a, b]) <= set("寅巳申") or set([a, b]) <= set("丑戌未") or set([a, b]) == set("子卯"):
            return "형"
        if a + b in ["子酉", "丑辰", "寅亥", "卯午", "巳申", "未戌"] or b + a in ["子酉", "丑辰", "寅亥", "卯午", "巳申", "未戌"]:
            return "파"
        if any(a in g and b in g for g in ["寅卯辰", "巳午未", "申酉戌", "亥子丑"]):
            return "방합"
        return "무난"

    for a, b, exp in [("午", "未", "육합"), ("丑", "未", "충"), ("子", "未", "해"), ("辰", "未", "무난"),
                      ("戌", "未", "형"), ("亥", "未", "반합"), ("卯", "未", "반합"), ("未", "未", "본명년"),
                      ("寅", "申", "충"), ("酉", "申", "방합"), ("巳", "未", "방합"), ("午", "午", "형"),
                      ("寅", "亥", "육합"), ("巳", "申", "육합"), ("子", "丑", "육합")]:
        chk("rel_%s_%s_%s" % (a, b, exp), rel(a, b) == exp, rel(a, b))

    passed = sum(1 for c in checks if c["ok"])
    total = len(checks)
    result = {
        "passed": passed, "total": total, "failed": total - passed,
        "reference_cases": len(REFERENCE), "reference_checks": len(REFERENCE) * 4,
        "term_cases": len(TERM_REFERENCE), "term_max_error_min": round(max_err, 2),
        "all_ok": passed == total,
        "failures": [c for c in checks if not c["ok"]],
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=1)
    print("=" * 68)
    print("verify_saju: %d/%d 통과 · 기준표 %d건(%d항목) · 절입 %d건 최대오차 %.1f분" % (
        passed, total, len(REFERENCE), len(REFERENCE) * 4, len(TERM_REFERENCE), max_err))
    print("결과 저장:", OUT)
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())
