/*!
 * saju.js — 2027 정미년 신년운세 웹앱용 만세력·오행 계산 엔진 (100% 클라이언트 사이드, 외부 의존 없음)
 *
 * - 연주: 입춘(태양 황경 315°) 시각 기준으로 전환
 * - 월주: 12절(입춘·경칩·청명·입하·망종·소서·입추·백로·한로·입동·대설·소한) 절입 시각 기준
 * - 일주: 율리우스 적일(JDN) 기반 60갑자 순환 — 2000-01-01 = 戊午日(55번) 기준
 * - 시주: 2시간 간격 12시진(자시 23:00~01:00), 일간에 따른 오서둔(五鼠遁)
 * - 절입 시각은 Meeus 태양 황경 근사식(연 1900~2100)으로 계산하며 오차는 ±10분 안팎입니다.
 *
 * 브라우저에서는 window.Saju, Node에서는 module.exports 로 노출합니다.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Saju = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  var STEMS_KR = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
  var BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  var BRANCHES_KR = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  var ELEMENTS = ["木", "火", "土", "金", "水"];
  var ELEMENTS_KR = ["목", "화", "토", "금", "수"];
  var ELEMENTS_HANJA = ["木", "火", "土", "金", "水"];
  var ZODIAC_NAMES = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"];
  var ZODIAC_HANJA = ["鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"];
  var STEM_ELEM = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];            // 甲乙木 丙丁火 戊己土 庚辛金 壬癸水
  var BRANCH_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];    // 子水 丑土 寅木 卯木 辰土 巳火 午火 未土 申金 酉金 戌土 亥水
  var KST_MS = 9 * 3600 * 1000;

  // 12절(節) — 사주 월의 경계. 태양 황경(도)과 대략적인 양력 (월, 일)
  var JIE = [
    { name: "입춘", deg: 315, m: 2, d: 4 },
    { name: "경칩", deg: 345, m: 3, d: 6 },
    { name: "청명", deg: 15, m: 4, d: 5 },
    { name: "입하", deg: 45, m: 5, d: 6 },
    { name: "망종", deg: 75, m: 6, d: 6 },
    { name: "소서", deg: 105, m: 7, d: 7 },
    { name: "입추", deg: 135, m: 8, d: 8 },
    { name: "백로", deg: 165, m: 9, d: 8 },
    { name: "한로", deg: 195, m: 10, d: 8 },
    { name: "입동", deg: 225, m: 11, d: 7 },
    { name: "대설", deg: 255, m: 12, d: 7 },
    { name: "소한", deg: 285, m: 1, d: 6 }     // 다음 해 1월
  ];
  var JIE_MONTH_BRANCH = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1]; // 인·묘·진·사·오·미·신·유·술·해·자·축

  // ---------------------------------------------------------------- 율리우스 적일
  function jdFromUTC(ms) {
    var d = new Date(ms);
    var Y = d.getUTCFullYear();
    var M = d.getUTCMonth() + 1;
    var dayFrac = d.getUTCDate() + (d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 + d.getUTCMilliseconds() / 3600000) / 24;
    if (M <= 2) { Y -= 1; M += 12; }
    var A = Math.floor(Y / 100);
    var B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + dayFrac + B - 1524.5;
  }

  function msFromJD(jd) {
    var z = Math.floor(jd + 0.5);
    var f = jd + 0.5 - z;
    var alpha = Math.floor((z - 1867216.25) / 36524.25);
    var A = z + 1 + alpha - Math.floor(alpha / 4);
    var B = A + 1524;
    var C = Math.floor((B - 122.1) / 365.25);
    var D = Math.floor(365.25 * C);
    var E = Math.floor((B - D) / 30.6001);
    var day = B - D - Math.floor(30.6001 * E) + f;
    var month = E < 14 ? E - 1 : E - 13;
    var year = month > 2 ? C - 4716 : C - 4715;
    var dayInt = Math.floor(day);
    var frac = day - dayInt;
    return Date.UTC(year, month - 1, dayInt) + Math.round(frac * 86400000);
  }

  // 태양 겉보기 황경(도) — Meeus 저정밀도 식
  function sunApparentLongitude(jd) {
    var T = (jd - 2451545.0) / 36525.0;
    var L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    var M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    var Mr = (M % 360) * Math.PI / 180;
    var C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr)
      + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr)
      + 0.000289 * Math.sin(3 * Mr);
    var trueLong = L0 + C;
    var om = (125.04 - 1934.136 * T) * Math.PI / 180;
    var app = trueLong - 0.00569 - 0.00478 * Math.sin(om);
    return ((app % 360) + 360) % 360;
  }

  // 태양 황경이 targetDeg 가 되는 UTC 시각(ms)
  function findSolarTermUTC(year, targetDeg, approxMonth, approxDay) {
    var jd = jdFromUTC(Date.UTC(year, approxMonth - 1, approxDay, 0, 0, 0));
    for (var i = 0; i < 60; i++) {
      var lon = sunApparentLongitude(jd);
      var diff = (((targetDeg - lon + 180) % 360) + 360) % 360 - 180;
      jd += diff / 0.9856;
      if (Math.abs(diff) < 1e-7) break;
    }
    return msFromJD(jd);
  }

  // 사주년 sajuYear(입춘 ~ 다음 입춘)의 12절 시각(UTC ms) — [입춘, 경칩, ..., 소한(다음 해 1월)]
  var jieCache = {};
  function getJieList(sajuYear) {
    if (jieCache[sajuYear]) return jieCache[sajuYear];
    var list = [];
    for (var k = 0; k < 12; k++) {
      var t = JIE[k];
      var y = (k === 11) ? sajuYear + 1 : sajuYear;
      list.push({
        name: t.name,
        deg: t.deg,
        branch: JIE_MONTH_BRANCH[k],
        utcMs: findSolarTermUTC(y, t.deg, t.m, t.d)
      });
    }
    jieCache[sajuYear] = list;
    return list;
  }

  function sexagenary(stem, branch) {
    // 천간·지지 인덱스(0~9, 0~11)로 60갑자 인덱스(0=甲子)를 구한다
    for (var i = 0; i < 60; i++) {
      if (i % 10 === stem && i % 12 === branch) return i;
    }
    return 0;
  }

  function ganzhiText(idx) {
    var s = idx % 10, b = idx % 12;
    return STEMS[s] + BRANCHES[b];
  }

  function ganzhiKR(idx) {
    var s = idx % 10, b = idx % 12;
    return STEMS_KR[s] + BRANCHES_KR[b];
  }

  /**
   * 사주 네 기둥 계산
   * @param {{y:number,m:number,d:number,hour:(number|null),minute:(number|undefined)}} input
   *        y/m/d = 양력, hour = 0~23 (모르면 null)
   * @returns {object}
   */
  function computePillars(input) {
    var y = input.y, m = input.m, d = input.d;
    var hour = (input.hour === null || input.hour === undefined) ? null : input.hour;
    var minute = (input.minute === undefined || input.minute === null) ? 0 : input.minute;
    var hh = hour === null ? 12 : hour;
    var utcMs = Date.UTC(y, m - 1, d, hh, hour === null ? 0 : minute, 0) - KST_MS;

    // 1) 사주년: 올해 입춘 전이면 전년
    var jieThis = getJieList(y);
    var sajuYear = utcMs < jieThis[0].utcMs ? y - 1 : y;
    var jie = getJieList(sajuYear);
    var yearIdx = ((sajuYear - 4) % 60 + 60) % 60;
    var yStem = yearIdx % 10, yBranch = yearIdx % 12;

    // 2) 월주: 마지막으로 지난 절(節)
    var monthK = 0;
    for (var k = 0; k < 12; k++) {
      if (utcMs >= jie[k].utcMs) monthK = k;
    }
    var mBranch = JIE_MONTH_BRANCH[monthK];
    var firstMonthStem = ((yStem % 5) * 2 + 2) % 10; // 인월 천간: 甲己丙作首 …
    var mStem = (firstMonthStem + monthK) % 10;
    var monthIdx = sexagenary(mStem, mBranch);

    // 3) 일주: 2000-01-01(戊午, 54번) 기준 날수 차이
    var dayNum = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1)) / 86400000);
    var dayIdx = ((dayNum + 54) % 60 + 60) % 60;
    var dStem = dayIdx % 10, dBranch = dayIdx % 12;

    // 4) 시주
    var hourPillar = null;
    if (hour !== null) {
      var hBranch = Math.floor(((hour + 1) % 24) / 2);
      var hStem = (2 * (dStem % 5) + hBranch) % 10;
      hourPillar = {
        stem: hStem, branch: hBranch, index: sexagenary(hStem, hBranch),
        hanja: STEMS[hStem] + BRANCHES[hBranch], kr: STEMS_KR[hStem] + BRANCHES_KR[hBranch],
        element: ELEMENTS[STEM_ELEM[hStem]], branchElement: ELEMENTS[BRANCH_ELEM[hBranch]],
        branchName: ZODIAC_NAMES[hBranch]
      };
    }

    // 5) 오행 분포 (여덟 글자 — 시 모름이면 여섯 글자)
    var counts = [0, 0, 0, 0, 0];
    counts[STEM_ELEM[yStem]]++; counts[BRANCH_ELEM[yBranch]]++;
    counts[STEM_ELEM[mStem]]++; counts[BRANCH_ELEM[mBranch]]++;
    counts[STEM_ELEM[dStem]]++; counts[BRANCH_ELEM[dBranch]]++;
    if (hourPillar) { counts[STEM_ELEM[hourPillar.stem]]++; counts[BRANCH_ELEM[hourPillar.branch]]++; }
    var totalChars = hourPillar ? 8 : 6;

    var prevJie = null, nextJie = null;
    // 절입 경계 안내용: 직전·다음 절
    for (var j = 0; j < 12; j++) {
      if (jie[j].utcMs <= utcMs) prevJie = jie[j];
      if (jie[j].utcMs > utcMs && !nextJie) nextJie = jie[j];
    }
    if (!nextJie) nextJie = getJieList(sajuYear + 1)[0];

    var zodiacIndex = yBranch; // 자=쥐(0) … 미=양(7) … 해=돼지(11)

    return {
      input: { y: y, m: m, d: d, hour: hour, minute: minute },
      sajuYear: sajuYear,
      beforeIpchun: sajuYear !== y && m <= 2,
      year: {
        stem: yStem, branch: yBranch, index: yearIdx,
        hanja: STEMS[yStem] + BRANCHES[yBranch], kr: STEMS_KR[yStem] + BRANCHES_KR[yBranch],
        element: ELEMENTS[STEM_ELEM[yStem]], branchElement: ELEMENTS[BRANCH_ELEM[yBranch]],
        zodiac: ZODIAC_NAMES[yBranch], zodiacHanja: ZODIAC_HANJA[yBranch]
      },
      month: {
        stem: mStem, branch: mBranch, index: monthIdx, jieName: jie[monthK].name,
        hanja: STEMS[mStem] + BRANCHES[mBranch], kr: STEMS_KR[mStem] + BRANCHES_KR[mBranch],
        element: ELEMENTS[STEM_ELEM[mStem]], branchElement: ELEMENTS[BRANCH_ELEM[mBranch]]
      },
      day: {
        stem: dStem, branch: dBranch, index: dayIdx,
        hanja: STEMS[dStem] + BRANCHES[dBranch], kr: STEMS_KR[dStem] + BRANCHES_KR[dBranch],
        element: ELEMENTS[STEM_ELEM[dStem]], branchElement: ELEMENTS[BRANCH_ELEM[dBranch]],
        branchName: ZODIAC_NAMES[dBranch]
      },
      hour: hourPillar,
      dayMaster: ELEMENTS[STEM_ELEM[dStem]],
      dayMasterHanja: STEMS[dStem],
      elements: {
        counts: counts, total: totalChars,
        ratio: counts.map(function (c) { return Math.round((c / totalChars) * 1000) / 10; }),
        names: ELEMENTS, namesKr: ELEMENTS_KR
      },
      zodiacIndex: zodiacIndex,
      zodiac: ZODIAC_NAMES[zodiacIndex],
      zodiacHanja: ZODIAC_HANJA[zodiacIndex],
      prevJie: prevJie ? prevJie.name : null,
      nextJie: nextJie ? nextJie.name : null,
      nextJieUTC: nextJie ? nextJie.utcMs : null
    };
  }

  // ---------------------------------------------------------------- 지지 관계
  var LIUHE = [["子", "丑"], ["寅", "亥"], ["卯", "戌"], ["辰", "酉"], ["巳", "申"], ["午", "未"]];
  var SANHE = [["申", "子", "辰"], ["亥", "卯", "未"], ["寅", "午", "戌"], ["巳", "酉", "丑"]];
  var BANGHE = [["寅", "卯", "辰"], ["巳", "午", "未"], ["申", "酉", "戌"], ["亥", "子", "丑"]];
  var CHONG = [["子", "午"], ["丑", "未"], ["寅", "申"], ["卯", "酉"], ["辰", "戌"], ["巳", "亥"]];
  var XING3 = [["寅", "巳", "申"], ["丑", "戌", "未"]];
  var XING2 = [["子", "卯"]];
  var ZIXING = ["辰", "午", "酉", "亥"];
  var HAI = [["子", "未"], ["丑", "午"], ["寅", "巳"], ["卯", "辰"], ["申", "亥"], ["酉", "戌"]];
  var PO = [["子", "酉"], ["丑", "辰"], ["寅", "亥"], ["卯", "午"], ["巳", "申"], ["未", "戌"]];

  function pairIn(list, a, b) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if ((p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)) return true;
    }
    return false;
  }
  function tripleIn(list, a, b) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (a !== b && p.indexOf(a) >= 0 && p.indexOf(b) >= 0) return true;
    }
    return false;
  }

  /**
   * 두 지지의 관계 — { type, label, bonus, note }
   * type: 육합 / 반합 / 방합 / 무난 / 본명년 / 파 / 형 / 해 / 충
   */
  function branchRelation(a, b) {
    var A = BRANCHES.indexOf(a), B = BRANCHES.indexOf(b);
    if (A < 0 || B < 0) { // 이름(쥐·소…)이면 변환
      A = ZODIAC_NAMES.indexOf(a); B = ZODIAC_NAMES.indexOf(b);
    }
    if (A < 0 || B < 0) return { type: "무난", label: "무난", bonus: 0, note: "" };
    var ca = BRANCHES[A], cb = BRANCHES[B];
    if (A === B) {
      if (ZIXING.indexOf(ca) >= 0) return { type: "형", label: "자형(自刑)", bonus: -3, note: "같은 기운이 겹쳐 스스로를 몰아세우기 쉬운 달 — 속도를 늦추세요." };
      return { type: "본명년", label: "본명년(같은 띠)", bonus: 0, note: "본명년(값태세) — 큰 변화보다 재정비와 건강 관리에 힘을 주세요." };
    }
    if (pairIn(LIUHE, ca, cb)) return { type: "육합", label: "육합(六合)", bonus: 8, note: "서로를 채워 주는 육합의 기운 — 인연·계약·협업에 좋은 달입니다." };
    if (tripleIn(SANHE, ca, cb)) return { type: "반합", label: "삼합(三合) 반합", bonus: 6, note: "삼합의 기운이 은은하게 들어오는 달 — 동료·친구와 함께하면 더 좋습니다." };
    if (pairIn(CHONG, ca, cb)) return { type: "충", label: "충(沖)", bonus: -9, note: "변동이 큰 충의 달 — 큰 결정·큰 지출은 한 박자 늦추고 말조심하세요." };
    if (pairIn(XING2, ca, cb) || tripleIn(XING3, ca, cb)) return { type: "형", label: "형(刑)", bonus: -4, note: "예민함이 올라오는 형의 달 — 서두르지 말고 일정에 여유를 두세요." };
    if (pairIn(HAI, ca, cb)) return { type: "해", label: "해(害)", bonus: -4, note: "오해가 생기기 쉬운 해의 달 — 중요한 약속은 글로 남기세요." };
    if (pairIn(PO, ca, cb)) return { type: "파", label: "파(破)", bonus: -3, note: "작은 균열이 생기는 파의 달 — 미뤄 둔 일을 하나씩 정리하세요." };
    if (tripleIn(BANGHE, ca, cb)) return { type: "방합", label: "방합(方合)", bonus: 4, note: "한 방향으로 기운이 모이는 방합의 달 — 같은 목표를 가진 사람들과 힘을 합치기 좋습니다." };
    return { type: "무난", label: "무난", bonus: 1, note: "무난하게 흐르는 달 — 하던 일을 꾸준히 이어 가기 좋습니다." };
  }

  // 오행 상생·상극: a가 b를 생하면 '상생', 극하면 '상극'
  function elementRelation(a, b) {
    var ia = ELEMENTS.indexOf(a), ib = ELEMENTS.indexOf(b);
    if (ia < 0 || ib < 0) return { type: "무난", bonus: 0, label: "무난" };
    if (ia === ib) return { type: "비화", bonus: 2, label: "같은 오행(비화)" };
    if ((ia + 1) % 5 === ib) return { type: "상생", bonus: 6, label: ELEMENTS[ia] + "生" + ELEMENTS[ib] + " · 상생" };
    if ((ib + 1) % 5 === ia) return { type: "생을 받음", bonus: 4, label: ELEMENTS[ib] + "生" + ELEMENTS[ia] + " · 생을 받음" };
    if ((ia + 2) % 5 === ib) return { type: "상극", bonus: -4, label: ELEMENTS[ia] + "剋" + ELEMENTS[ib] + " · 상극" };
    if ((ib + 2) % 5 === ia) return { type: "극을 받음", bonus: -4, label: ELEMENTS[ib] + "剋" + ELEMENTS[ia] + " · 극을 받음" };
    return { type: "무난", bonus: 0, label: "무난" };
  }

  return {
    STEMS: STEMS, STEMS_KR: STEMS_KR, BRANCHES: BRANCHES, BRANCHES_KR: BRANCHES_KR,
    ELEMENTS: ELEMENTS, ELEMENTS_KR: ELEMENTS_KR, ZODIAC_NAMES: ZODIAC_NAMES, ZODIAC_HANJA: ZODIAC_HANJA,
    STEM_ELEM: STEM_ELEM, BRANCH_ELEM: BRANCH_ELEM, JIE: JIE, JIE_MONTH_BRANCH: JIE_MONTH_BRANCH,
    jdFromUTC: jdFromUTC, msFromJD: msFromJD,
    sunApparentLongitude: sunApparentLongitude, findSolarTermUTC: findSolarTermUTC,
    getJieList: getJieList, sexagenary: sexagenary, ganzhiText: ganzhiText, ganzhiKR: ganzhiKR,
    computePillars: computePillars, branchRelation: branchRelation, elementRelation: elementRelation
  };
});
