/*!
 * app.js — 2027 정미년 신년운세 웹앱 UI 로직 (탭·사주 결과·오행 차트·12띠·월별·궁합·타로·결과 카드 PNG)
 * 외부 요청 없음. 모든 계산은 saju.js + fortune-data.js 로 브라우저 안에서만 수행합니다.
 */
(function () {
  "use strict";

  var D = window.FORTUNE_DATA;
  var S = window.Saju;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var EMOJI = ["🐭", "🐮", "🐯", "🐰", "🐲", "🐍", "🐴", "🐐", "🐵", "🐔", "🐶", "🐷"];
  var HOUR_BRANCH_KR = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  var SUB_KEYS = ["재물", "직장", "건강", "애정"];
  var LS_TAROT = "fortune2027_tarot_v1";
  var LS_INPUT = "fortune2027_input_v1";

  var state = { result: null, zodiacIndex: null, love: null, tarotIndex: null };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function todayKey() {
    var t = new Date();
    return t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-" + pad2(t.getDate());
  }
  function parseDate(str) {
    if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
    var p = str.split("-").map(Number);
    var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    if (dt.getUTCFullYear() !== p[0] || dt.getUTCMonth() !== p[1] - 1 || dt.getUTCDate() !== p[2]) return null;
    return { y: p[0], m: p[1], d: p[2] };
  }
  function zodiacByName(name) {
    for (var i = 0; i < D.zodiacs.length; i++) if (D.zodiacs[i].name === name) return D.zodiacs[i];
    return null;
  }
  function zodiacIndexByName(name) {
    for (var i = 0; i < D.zodiacs.length; i++) if (D.zodiacs[i].name === name) return i;
    return 0;
  }

  // ------------------------------------------------------------ 탭
  function initTabs() {
    var tabs = $$(".tab");
    tabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-tab");
        tabs.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        ["fortune", "zodiac", "monthly", "love"].forEach(function (k) {
          var panel = $("#panel-" + k);
          var on = k === key;
          panel.classList.toggle("is-active", on);
          if (on) { panel.removeAttribute("hidden"); } else { panel.setAttribute("hidden", ""); }
        });
        if (key === "monthly") renderMonthly();
        if (key === "zodiac" && state.zodiacIndex === null && state.result) selectZodiac(state.result.zi);
      });
    });
  }

  // ------------------------------------------------------------ 초기화: 폼·선택지
  function initSelects() {
    var hourSel = $("#in-hour");
    for (var h = 0; h < 24; h++) {
      var hb = Math.floor(((h + 1) % 24) / 2);
      var opt = document.createElement("option");
      opt.value = String(h);
      opt.textContent = pad2(h) + "시 (" + HOUR_BRANCH_KR[hb] + "시)";
      hourSel.appendChild(opt);
    }
    var mSel = $("#month-zodiac");
    D.zodiacs.forEach(function (z, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = z.name + "띠 (" + z.branch + " · " + z.years[z.years.length - 1] + "년생 등)";
      mSel.appendChild(o);
    });
    mSel.addEventListener("change", function () {
      state.zodiacIndex = parseInt(mSel.value, 10);
      renderMonthly();
    });
  }
  var ZODIAC_HB = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];

  // ------------------------------------------------------------ 탭1: 내 운세
  function showMsg(el, text) {
    if (!text) { el.hidden = true; el.textContent = ""; return; }
    el.hidden = false; el.textContent = text;
  }

  function initFortuneForm() {
    var form = $("#fortune-form");
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = $("#form-msg");
      var nameVal = $("#in-name").value.trim();
      var dateStr = $("#in-birth").value;
      var dt = parseDate(dateStr);
      if (!dt) { showMsg(msg, "양력 생년월일을 입력해 주세요. (예: 1990-05-15)"); $("#in-birth").focus(); return; }
      if (dt.y < 1950 || dt.y > 2027) { showMsg(msg, "1950년~2027년 사이의 생년월일을 입력해 주세요."); return; }
      var hourVal = $("#in-hour").value;
      var hour = hourVal === "unknown" ? null : parseInt(hourVal, 10);
      var gender = $("#in-gender").value;
      showMsg(msg, "");

      var p = S.computePillars({ y: dt.y, m: dt.m, d: dt.d, hour: hour, minute: 0 });
      var z = zodiacByName(p.zodiac);
      var zi = zodiacIndexByName(p.zodiac);
      var dmMod = D.dayMasterMod[p.dayMaster] || D.dayMasterMod["土"];

      var subs = {};
      SUB_KEYS.forEach(function (k) { subs[k] = clamp(z.subs[k] + dmMod[k], 51, 97); });
      var modAvg = Math.round((dmMod["재물"] + dmMod["직장"] + dmMod["건강"] + dmMod["애정"]) / 3);
      var total = clamp(z.total + modAvg, 45, 98);

      // 오행 분포: 적은 오행(부족) · 많은 오행(과다)
      var counts = p.elements.counts;
      var minI = 0, maxI = 0;
      for (var i = 1; i < 5; i++) {
        if (counts[i] < counts[minI]) minI = i;
        if (counts[i] > counts[maxI]) maxI = i;
      }
      // 부족 오행이 일간과 같으면 두 번째로 적은 오행을 보완 오행으로 (같은 기운을 또 채우지 않도록)
      if (S.ELEMENTS[minI] === p.dayMaster) {
        var order = [0, 1, 2, 3, 4].sort(function (a, b) { return counts[a] - counts[b] || a - b; });
        minI = order.filter(function (k) { return S.ELEMENTS[k] !== p.dayMaster; })[0];
      }
      var compElem = S.ELEMENTS[minI];
      var comp = D.complement[compElem];
      var nowMonth = new Date().getMonth() + 1;
      var monthTheme = D.months[nowMonth - 1];
      var luckyNumber = ((p.day.index % 9) + 1) + " · " + (((p.day.index * 7 + 3) % 9) + 1);

      state.result = {
        name: nameVal, gender: gender, pillars: p, z: z, zi: zi,
        total: total, subs: subs, dmMod: dmMod,
        minElem: compElem, maxElem: S.ELEMENTS[maxI], minCount: counts[minI], maxCount: counts[maxI],
        complement: comp, luckyNumber: luckyNumber, monthTheme: monthTheme, monthNo: nowMonth
      };
      state.zodiacIndex = zi;
      renderResult();
    });
  }

  function pillarCell(label, p) {
    if (!p) {
      return '<div class="pillar is-empty" data-pillar="시주"><div class="p-label">시주</div><div class="p-hanja">?</div><div class="p-kr">모름</div><span class="p-elem">제외</span></div>';
    }
    return '<div class="pillar' + (label === "일주" ? " is-me" : "") + '" data-pillar="' + label + '">' +
      '<div class="p-label">' + label + '</div>' +
      '<div class="p-hanja">' + p.hanja + '</div>' +
      '<div class="p-kr">' + p.kr + '</div>' +
      '<span class="p-elem">' + p.element + '·' + p.branchElement + '</span></div>';
  }

  function renderResult() {
    var r = state.result;
    if (!r) return;
    var p = r.pillars, z = r.z;
    $("#fortune-result").hidden = false;

    $("#res-title").textContent = (r.name ? r.name + "님의" : "나의") + " 2027 정미년 운세";
    $("#res-zodiac").innerHTML = "<span>" + z.zodiacHanja + "</span><b>" + z.branch + "</b>" + z.name + "띠";
    var lead;
    if (p.beforeIpchun) {
      lead = "입춘(2월 4일경) 전 출생이라 사주 연주와 띠를 전년 기준 " + p.year.hanja + "(" + p.year.zodiac + "띠)로 계산했어요. 2027 정미년 운세는 이 띠를 기준으로 봅니다.";
    } else {
      lead = "사주 기준 띠는 " + z.name + "띠(" + z.hanja + "), 일간은 " + p.dayMasterHanja + "(" + p.dayMaster + ") 기운이에요. 2027 정미년은 " + z.rel2027Label + " 관계로 들어옵니다.";
    }
    $("#res-lead").textContent = lead;

    $("#res-pillars").innerHTML =
      pillarCell("연주", p.year) + pillarCell("월주", p.month) + pillarCell("일주", p.day) + pillarCell("시주", p.hour);
    $("#res-pillar-note").textContent = "월주는 " + p.month.jieName + " 절입 이후 기준 · 다음 절은 " + p.nextJie +
      " · 일주 " + p.day.hanja + "(" + p.day.kr + ") · 시각은 한국 표준시 기준(출생지 경도 보정 없음)";

    // 오행 분포
    var counts = p.elements.counts, totalChars = p.elements.total;
    $("#elem-note").textContent = (p.hour ? "여덟 글자" : "시주를 뺀 여섯 글자") + "에서 각 오행이 차지하는 비율이에요. (합계 " + totalChars + "글자)";
    var barsHtml = "";
    for (var i = 0; i < 5; i++) {
      var el = S.ELEMENTS[i];
      var pct = Math.round((counts[i] / totalChars) * 100);
      barsHtml += '<div class="elem-row" data-elem="' + el + '">' +
        '<div class="elem-name">' + el + ' <small>' + S.ELEMENTS_KR[i] + '</small></div>' +
        '<div class="elem-track"><div class="elem-fill e-fill-' + el + '" style="width:' + (counts[i] ? Math.max(pct, 4) : 0) + '%"></div></div>' +
        '<div class="elem-count">' + counts[i] + '개 ' + pct + '%</div></div>';
    }
    $("#res-elements").innerHTML = barsHtml;
    $("#elem-tip").textContent = r.maxElem + " 기운이 " + r.maxCount + "개로 많고, " + r.minElem + " 기운은 " + r.minCount +
      "개로 적어요. 부족한 " + r.minElem + " 기운은 " + r.complement.color + " 색, " + r.complement.direction +
      " 방향, " + r.complement.habit + " 같은 습관으로 채워 보세요.";

    // 총운
    $("#res-total").textContent = String(r.total);
    var ring = $("#res-total-ring");
    ring.style.setProperty("--p", String(r.total));
    ring.setAttribute("aria-label", "2027 총운 " + r.total + "점");
    $("#res-keyword").textContent = "올해의 키워드 · " + z.keyword;
    $("#res-summary").textContent = z.summary;
    $("#res-dmline").textContent = r.dmMod.line;

    var subsHtml = "";
    SUB_KEYS.forEach(function (k) {
      subsHtml += '<div class="subscore" data-sub="' + k + '"><div class="s-head">' + k + '<span>' + r.subs[k] + '</span></div>' +
        '<div class="s-track"><div class="s-fill" style="width:' + r.subs[k] + '%"></div></div></div>';
    });
    $("#res-subs").innerHTML = subsHtml;
    $("#res-caution").innerHTML = "<b>2027 주의 포인트</b> — " + z.caution;

    var lucky = [
      ["행운의 색", r.complement.color],
      ["행운의 숫자", r.luckyNumber],
      ["행운의 방향", r.complement.direction],
      [r.monthNo + "월의 키워드", r.monthTheme.theme]
    ];
    $("#res-lucky").innerHTML = lucky.map(function (x) {
      return '<div class="lucky-chip"><div class="l-label">' + x[0] + '</div><div class="l-value">' + x[1] + '</div></div>';
    }).join("");

    $("#copy-msg").textContent = "";
    // 내 띠를 월별 탭과 12띠 탭에 반영
    $("#month-zodiac").value = String(r.zi);
    $("#month-hint").textContent = "내 운세의 " + z.name + "띠로 자동 설정했어요. 다른 띠를 골라 비교해 볼 수도 있어요.";
    renderMonthly();
    selectZodiac(r.zi);

    // 결과로 스크롤
    try { $("#fortune-result").scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) { /* noop */ }
  }

  // ------------------------------------------------------------ 공유 텍스트
  function shareText() {
    var r = state.result;
    if (!r) return "";
    var who = r.name ? r.name + " · " : "";
    return "[2027 정미년 신년운세]\n" +
      who + r.z.name + "띠 (" + r.z.hanja + ") · 총운 " + r.total + "점\n" +
      "재물 " + r.subs["재물"] + " · 직장 " + r.subs["직장"] + " · 건강 " + r.subs["건강"] + " · 애정 " + r.subs["애정"] + "\n" +
      "올해의 키워드: " + r.z.keyword + "\n" +
      "행운: " + r.complement.color + " / 숫자 " + r.luckyNumber + " / " + r.complement.direction + "\n" +
      "주의 포인트: " + r.z.caution + "\n" +
      "→ 내 사주로 무료 확인: " + D.meta.webapp;
  }

  function copyShare() {
    var text = shareText();
    var msgEl = $("#copy-msg");
    if (!text) return;
    function done(ok) {
      msgEl.textContent = ok ? "결과를 복사했어요. 카톡에 붙여넣어 공유해 보세요." : "복사가 어려우면 결과 카드를 이미지로 저장해 공유해 보세요.";
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed"; ta.style.left = "-9999px"; ta.style.top = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
      return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else {
      fallback();
    }
  }

  // ------------------------------------------------------------ 결과 카드 PNG (Canvas)
  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var lines = [];
    var line = "";
    var chars = String(text).split("");
    for (var i = 0; i < chars.length; i++) {
      var test = line + chars[i];
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = chars[i];
        if (maxLines && lines.length >= maxLines) break;
      } else {
        line = test;
      }
    }
    if (line && (!maxLines || lines.length < maxLines)) lines.push(line);
    for (var k = 0; k < lines.length; k++) {
      ctx.fillText(lines[k], x, y + k * lineHeight);
    }
    return lines.length;
  }

  function drawResultCard() {
    var r = state.result;
    if (!r) return null;
    var cv = $("#result-canvas");
    var W = 1080, H = 1350;
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d");
    var SANS = '"Noto Sans KR","Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    var SERIF = '"Noto Serif KR","Nanum Myeongjo","Batang",serif';

    // 배경
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#2A0A13"); g.addColorStop(0.5, "#4A1120"); g.addColorStop(1, "#5C1526");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W - 120, 80, 20, W - 120, 80, 460);
    rg.addColorStop(0, "rgba(212,168,91,0.40)"); rg.addColorStop(1, "rgba(212,168,91,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, 600);
    ctx.strokeStyle = "#D4A85B"; ctx.lineWidth = 4; ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.strokeStyle = "rgba(212,168,91,0.45)"; ctx.lineWidth = 1.5; ctx.strokeRect(54, 54, W - 108, H - 108);

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#E8C27A"; ctx.font = "700 30px " + SANS; ctx.textAlign = "left";
    ctx.fillText("丁未年 · 붉은 양의 해 · 2027", 84, 118);
    ctx.fillStyle = "#FFF3DC"; ctx.font = "800 66px " + SERIF;
    ctx.fillText("2027 정미년 신년운세", 84, 200);

    ctx.fillStyle = "#E8C27A"; ctx.font = "800 40px " + SANS;
    ctx.fillText((r.name ? r.name + "님" : "나") + " · " + r.z.name + "띠 (" + r.z.hanja + ")", 84, 268);
    ctx.textAlign = "right"; ctx.fillStyle = "#FFF3DC"; ctx.font = "800 84px " + SERIF;
    var zi = zodiacIndexByName(r.z.name);
    ctx.fillText(EMOJI[zi], W - 88, 240);
    ctx.textAlign = "left";

    // 사주 네 기둥
    var px = 84, pw = 216, pgap = 16, py = 306, ph = 168;
    var cells = [["연주", r.pillars.year], ["월주", r.pillars.month], ["일주", r.pillars.day], ["시주", r.pillars.hour]];
    cells.forEach(function (c, i) {
      var x = px + i * (pw + pgap);
      ctx.fillStyle = "rgba(255,248,232,0.08)";
      roundRect(ctx, x, py, pw, ph, 18); ctx.fill();
      ctx.strokeStyle = i === 2 ? "#D4A85B" : "rgba(212,168,91,0.5)"; ctx.lineWidth = i === 2 ? 3 : 1.5;
      roundRect(ctx, x, py, pw, ph, 18); ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = "#C9B08A"; ctx.font = "700 24px " + SANS;
      ctx.fillText(c[0], x + pw / 2, py + 40);
      if (c[1]) {
        ctx.fillStyle = "#FFF3DC"; ctx.font = "800 58px " + SERIF;
        ctx.fillText(c[1].hanja, x + pw / 2, py + 104);
        ctx.fillStyle = "#D9BE92"; ctx.font = "600 24px " + SANS;
        ctx.fillText(c[1].kr, x + pw / 2, py + 142);
      } else {
        ctx.fillStyle = "#9A8270"; ctx.font = "800 48px " + SERIF;
        ctx.fillText("?", x + pw / 2, py + 104);
        ctx.fillStyle = "#9A8270"; ctx.font = "600 24px " + SANS;
        ctx.fillText("모름", x + pw / 2, py + 142);
      }
    });
    ctx.textAlign = "left";

    // 총운 점수 원
    var cx = 196, cy = 610, rad = 104;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,248,232,0.10)"; ctx.fill();
    ctx.lineWidth = 14; ctx.strokeStyle = "rgba(212,168,91,0.28)";
    ctx.beginPath(); ctx.arc(cx, cy, rad - 7, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#E3BC72"; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(cx, cy, rad - 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (r.total / 100)); ctx.stroke();
    ctx.lineCap = "butt";
    ctx.textAlign = "center"; ctx.fillStyle = "#FFF3DC"; ctx.font = "800 88px " + SERIF;
    ctx.fillText(String(r.total), cx, cy + 20);
    ctx.fillStyle = "#D9BE92"; ctx.font = "700 26px " + SANS;
    ctx.fillText("2027 총운", cx, cy + 56);
    ctx.textAlign = "left";

    // 키워드·한 줄 요약
    ctx.fillStyle = "#C9B08A"; ctx.font = "700 24px " + SANS;
    ctx.fillText("올해의 키워드", 344, 522);
    ctx.fillStyle = "#E8C27A"; ctx.font = "800 36px " + SANS;
    wrapText(ctx, r.z.keyword, 344, 568, W - 344 - 84, 46, 1);
    ctx.fillStyle = "#F4E6CE"; ctx.font = "500 27px " + SANS;
    wrapText(ctx, r.z.cardLine, 344, 624, W - 344 - 84, 40, 2);

    // 세부 점수 4칸
    var sy = 742, sw = 216, sgap = 16;
    SUB_KEYS.forEach(function (k, i) {
      var x = 84 + i * (sw + sgap);
      ctx.fillStyle = "rgba(255,248,232,0.08)";
      roundRect(ctx, x, sy, sw, 128, 16); ctx.fill();
      ctx.strokeStyle = "rgba(212,168,91,0.42)"; ctx.lineWidth = 1.5;
      roundRect(ctx, x, sy, sw, 128, 16); ctx.stroke();
      ctx.fillStyle = "#D9BE92"; ctx.font = "700 26px " + SANS; ctx.textAlign = "left";
      ctx.fillText(k, x + 20, sy + 42);
      ctx.fillStyle = "#FFF3DC"; ctx.font = "800 52px " + SERIF; ctx.textAlign = "right";
      ctx.fillText(String(r.subs[k]), x + sw - 20, sy + 56);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255,248,232,0.16)";
      roundRect(ctx, x + 20, sy + 88, sw - 40, 12, 6); ctx.fill();
      ctx.fillStyle = "#E3BC72";
      roundRect(ctx, x + 20, sy + 88, (sw - 40) * (r.subs[k] / 100), 12, 6); ctx.fill();
    });

    // 주의 포인트
    ctx.fillStyle = "rgba(184,69,90,0.22)";
    roundRect(ctx, 84, 898, W - 168, 104, 14); ctx.fill();
    ctx.fillStyle = "#F2B8A8"; ctx.font = "800 26px " + SANS;
    ctx.fillText("주의 포인트", 106, 934);
    ctx.fillStyle = "#F7E8D6"; ctx.font = "500 25px " + SANS;
    wrapText(ctx, r.z.caution, 106, 972, W - 168 - 44, 34, 2);

    // 행운 아이템 4칸
    var lk = [["행운의 색", r.complement.color], ["행운의 숫자", r.luckyNumber], ["행운의 방향", r.complement.direction], [r.monthNo + "월의 키워드", r.monthTheme.theme]];
    var ly = 1024, lw = 216;
    lk.forEach(function (x, i) {
      var xx = 84 + i * (lw + sgap);
      ctx.fillStyle = "rgba(232,194,122,0.14)";
      roundRect(ctx, xx, ly, lw, 104, 16); ctx.fill();
      ctx.strokeStyle = "rgba(212,168,91,0.55)"; ctx.lineWidth = 1.5;
      roundRect(ctx, xx, ly, lw, 104, 16); ctx.stroke();
      ctx.fillStyle = "#C9B08A"; ctx.font = "700 21px " + SANS;
      ctx.fillText(x[0], xx + 16, ly + 36);
      ctx.fillStyle = "#FFF3DC"; ctx.font = "800 28px " + SANS;
      wrapText(ctx, x[1], xx + 16, ly + 76, lw - 32, 30, 1);
    });

    // 면책 · URL
    ctx.fillStyle = "rgba(244,230,206,0.72)"; ctx.font = "500 20px " + SANS;
    wrapText(ctx, D.meta.disclaimer, 84, 1174, W - 168, 28, 2);
    ctx.fillStyle = "#E8C27A"; ctx.font = "700 25px " + SANS;
    ctx.fillText("내 사주로 무료 확인 → " + D.meta.webapp, 84, 1246);
    ctx.fillStyle = "rgba(217,190,146,0.7)"; ctx.font = "500 19px " + SANS;
    ctx.fillText("© 정윤수 · 2027 정미년 신년운세 · 재미·참고용", 84, 1284);

    return cv;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function saveCard() {
    var cv = drawResultCard();
    if (!cv) return;
    var r = state.result;
    var fname = "2027_신년운세_" + (r.name ? r.name.replace(/[\\/:*?"<>|\s]+/g, "_") : "나") + ".png";
    window.__fortuneLastCard = { w: cv.width, h: cv.height, bytes: cv.toDataURL("image/png").length, filename: fname };
    function trigger(url, revoke) {
      var a = document.createElement("a");
      a.href = url; a.download = fname; a.setAttribute("data-testid", "card-download");
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    if (cv.toBlob) {
      cv.toBlob(function (blob) {
        if (blob) trigger(URL.createObjectURL(blob), true);
        else trigger(cv.toDataURL("image/png"), false);
      }, "image/png");
    } else {
      trigger(cv.toDataURL("image/png"), false);
    }
  }

  // ------------------------------------------------------------ 탭2: 12띠
  function initZodiacGrid() {
    var grid = $("#zodiac-grid");
    grid.innerHTML = D.zodiacs.map(function (z, i) {
      return '<button type="button" class="z-card" data-zi="' + i + '" data-zodiac="' + z.name + '" aria-label="' + z.name + '띠 2027 운세 ' + z.total + '점">' +
        '<span class="z-emoji" aria-hidden="true">' + EMOJI[i] + '</span>' +
        '<span class="z-name">' + z.name + '띠</span>' +
        '<span class="z-score">' + z.total + '</span>' +
        '<span class="z-key">' + z.keyword + '</span></button>';
    }).join("");
    grid.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest(".z-card") : null;
      if (!btn) return;
      selectZodiac(parseInt(btn.getAttribute("data-zi"), 10));
    });
  }

  function monthlyChartHtml(zodiac, cls) {
    var scores = zodiac.monthly.map(function (m) { return m.score; });
    var sorted = scores.slice().sort(function (a, b) { return a - b; });
    var lowCut = sorted[1], best = sorted[sorted.length - 1];
    return '<div class="month-chart' + (cls ? " " + cls : "") + '">' + zodiac.monthly.map(function (m) {
      var h = clamp((m.score - 35) / 65 * 100, 10, 100);
      var cl = m.score <= lowCut ? " is-low" : (m.score === best ? " is-best" : "");
      return '<div class="mbar' + cl + '" data-month="' + m.m + '" title="' + m.m + '월 ' + m.score + '점 · ' + m.relLabel + '">' +
        '<span class="m-val">' + m.score + '</span>' +
        '<span class="m-track"><span class="m-fill" style="height:' + h + '%"></span></span>' +
        '<span class="m-label">' + m.m + '월</span></div>';
    }).join("") + "</div>";
  }

  function selectZodiac(zi) {
    state.zodiacIndex = zi;
    var z = D.zodiacs[zi];
    $$(".z-card").forEach(function (c) { c.classList.toggle("is-selected", parseInt(c.getAttribute("data-zi"), 10) === zi); });
    var detail = $("#zodiac-detail");
    detail.hidden = false;
    $("#zd-badge").textContent = z.branch;
    $("#zd-title").textContent = z.name + "띠 · " + z.hanja;
    $("#zd-meta").textContent = "띠 오행 " + z.element + " · 태어난 해 " + z.years.join(", ") + " · 2027 정미년과 " + z.rel2027Label + " 관계";
    $("#zd-score").innerHTML = z.total + "<small>2027 총운</small>";
    $("#zd-summary").textContent = z.summary;
    $("#zd-halves").innerHTML =
      '<div class="zd-half"><h4>상반기 흐름</h4><p>' + z.halves.first + '</p></div>' +
      '<div class="zd-half"><h4>하반기 흐름</h4><p>' + z.halves.second + '</p></div>';
    $("#zd-subs").innerHTML = SUB_KEYS.map(function (k) {
      return '<div class="subscore" data-sub="' + k + '"><div class="s-head">' + k + '<span>' + z.subs[k] + '</span></div>' +
        '<div class="s-track"><div class="s-fill" style="width:' + z.subs[k] + '%"></div></div></div>';
    }).join("");
    $("#zd-chart").outerHTML = monthlyChartHtml(z, "").replace('class="month-chart"', 'class="month-chart" id="zd-chart"');
    $("#zd-match").innerHTML = "<b>잘 맞는 띠</b> — " + z.matches.join(", ") + " · <b>좋은 달</b> — " + z.bestMonth + "월<br>" +
      "<b>행운의 색</b> " + z.lucky.color + " · <b>숫자</b> " + z.lucky.number + " · <b>방향</b> " + z.lucky.direction + " · <b>키워드</b> " + z.lucky.keyword;
    $("#zd-caution").innerHTML = "<b>조심할 달</b> — " + z.cautionMonths.join("월, ") + "월<br><b>주의 포인트</b> — " + z.caution;
  }

  // ------------------------------------------------------------ 탭3: 월별 흐름
  function renderMonthly() {
    var zi = state.zodiacIndex;
    if (zi === null) { zi = parseInt($("#month-zodiac").value, 10) || 0; state.zodiacIndex = zi; }
    var z = D.zodiacs[zi];
    $("#monthly-chart").outerHTML = monthlyChartHtml(z, "month-chart-lg").replace('class="month-chart month-chart-lg"', 'class="month-chart month-chart-lg" id="monthly-chart"');
    $("#monthly-rows").innerHTML = z.monthly.map(function (m) {
      return '<div class="mrow" data-month="' + m.m + '"><div class="m-month">' + m.m + '월<small>' + m.ganzhi + '월</small></div>' +
        '<div class="m-body"><b>' + m.m + '월 · ' + D.months[m.m - 1].theme + '</b><span class="m-score">' + m.score + '점 · ' + m.relLabel + '</span>' +
        '<p>' + m.note + '</p></div></div>';
    }).join("");
  }

  function initMonthStrip() {
    $("#month-ganzhi-strip").innerHTML = D.months.map(function (m) {
      return '<span class="gz-chip">' + m.m + '월 <small>' + m.ganzhi + '</small></span>';
    }).join("");
  }

  // ------------------------------------------------------------ 탭4: 궁합
  var COMPAT_NOTE = {
    "육합": "서로를 채워 주는 육합(六合)의 기운이 있어요.",
    "반합": "삼합(三合)의 기운을 함께 나누는 사이예요.",
    "방합": "같은 방향으로 기운이 모이는 방합(方合)이에요.",
    "무난": "특별히 부딪히는 기운 없이 무난하게 흐르는 사이예요.",
    "본명년": "같은 띠로 기운이 겹치는 사이예요.",
    "파": "작은 균열이 생기기 쉬운 파(破)의 관계예요.",
    "형": "서로 예민해지기 쉬운 형(刑)의 관계예요.",
    "해": "오해가 끼기 쉬운 해(害)의 관계예요.",
    "충": "정면으로 부딪히는 충(沖)의 관계예요."
  };
  var LOVE_ADVICE = {
    "육합": "서로 부족한 부분을 채워 주는 사이예요. 2027년에는 함께 계획한 일을 작게라도 실행해 보세요.",
    "반합": "함께할 때 힘이 커지는 사이예요. 공통의 목표 하나를 정해 함께 움직여 보세요.",
    "방합": "비슷한 방향을 바라보는 사이예요. 각자의 속도를 존중하면 오래갑니다.",
    "무난": "무난하게 흐르는 관계예요. 작은 관심과 인사가 관계를 키웁니다.",
    "본명년": "같은 띠라 닮은 점이 많아요. 닮은 점은 힘이 되고 고집은 부딪히니 역할을 나눠 보세요.",
    "파": "사소한 오해가 쌓이기 쉬워요. 약속과 역할을 글로 남겨 보세요.",
    "형": "서로 예민해지기 쉬운 해예요. 말을 조금만 부드럽게 다듬어 주세요.",
    "해": "말하지 않은 서운함이 쌓이기 쉬워요. 한 달에 한 번은 솔직하게 이야기해 보세요.",
    "충": "생각이 달라 부딪히기 쉬운 조합이에요. 다름을 인정하고 각자의 시간을 존중하세요."
  };

  function initLoveForm() {
    $("#love-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = $("#love-msg");
      var da = parseDate($("#love-birth-a").value), db = parseDate($("#love-birth-b").value);
      if (!da || !db) { showMsg(msg, "두 사람의 양력 생년월일을 모두 입력해 주세요."); return; }
      if (da.y < 1950 || da.y > 2027 || db.y < 1950 || db.y > 2027) { showMsg(msg, "1950년~2027년 사이의 생년월일을 입력해 주세요."); return; }
      showMsg(msg, "");
      var pa = S.computePillars({ y: da.y, m: da.m, d: da.d, hour: null, minute: 0 });
      var pb = S.computePillars({ y: db.y, m: db.m, d: db.d, hour: null, minute: 0 });
      var za = zodiacByName(pa.zodiac), zb = zodiacByName(pb.zodiac);
      var rel = S.branchRelation(za.branch, zb.branch);
      var erel = S.elementRelation(pa.dayMaster, pb.dayMaster);
      var total = clamp(Math.round(62 + rel.bonus * 2.2 + erel.bonus * 1.8), 35, 96);
      var jijiScore = clamp(Math.round(60 + rel.bonus * 4), 30, 96);
      var elemScore = clamp(Math.round(60 + erel.bonus * 5), 30, 96);
      var nameA = $("#love-name-a").value.trim() || "첫 번째 사람";
      var nameB = $("#love-name-b").value.trim() || "두 번째 사람";
      state.love = { pa: pa, pb: pb, za: za, zb: zb, rel: rel, erel: erel, total: total, jijiScore: jijiScore, elemScore: elemScore, nameA: nameA, nameB: nameB };

      var html = '<div class="love-top"><div class="love-score">' + total + '<small>2027 궁합 점수</small></div>' +
        '<div class="love-who"><b>' + nameA + '</b> ' + za.name + '띠(' + za.hanja + ') · 일간 ' + pa.dayMasterHanja + '(' + pa.dayMaster + ')<br>' +
        '<b>' + nameB + '</b> ' + zb.name + '띠(' + zb.hanja + ') · 일간 ' + pb.dayMasterHanja + '(' + pb.dayMaster + ')</div></div>' +
        '<div class="love-bars">' +
        '<div class="love-bar"><span>띠(지지) 궁합</span><span class="lb-track"><span class="lb-fill" style="width:' + jijiScore + '%"></span></span><span>' + jijiScore + '</span></div>' +
        '<div class="love-bar"><span>오행 궁합</span><span class="lb-track"><span class="lb-fill" style="width:' + elemScore + '%"></span></span><span>' + elemScore + '</span></div></div>' +
        '<p class="love-text">' + nameA + '(' + za.name + '띠)와 ' + nameB + '(' + zb.name + '띠)의 띠 관계는 <b>' + rel.label + '</b> — ' + (COMPAT_NOTE[rel.type] || "") +
        '</p><p class="love-text">오행으로는 <b>' + erel.label + '</b> 관계예요.</p>' +
        '<div class="love-advice"><b>2027 조언</b> — ' + LOVE_ADVICE[rel.type] + '</div>';
      var box = $("#love-result");
      box.innerHTML = html;
      box.hidden = false;
    });
  }

  // ------------------------------------------------------------ 탭4: 타로
  function tarotBackSvg() {
    return '<svg viewBox="0 0 220 330" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="타로 카드 뒷면">' +
      '<defs><linearGradient id="tb1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A0A13"/><stop offset="0.55" stop-color="#4A1120"/><stop offset="1" stop-color="#5C1526"/></linearGradient>' +
      '<radialGradient id="tb2" cx="0.5" cy="0.42" r="0.55"><stop offset="0" stop-color="#E8C27A" stop-opacity="0.55"/><stop offset="1" stop-color="#E8C27A" stop-opacity="0"/></radialGradient></defs>' +
      '<rect x="0" y="0" width="220" height="330" rx="16" fill="url(#tb1)"/>' +
      '<rect x="10" y="10" width="200" height="310" rx="11" fill="none" stroke="#D4A85B" stroke-width="2"/>' +
      '<rect x="18" y="18" width="184" height="294" rx="8" fill="none" stroke="#D4A85B" stroke-opacity="0.45" stroke-width="1"/>' +
      '<circle cx="110" cy="140" r="86" fill="url(#tb2)"/>' +
      '<circle cx="110" cy="140" r="62" fill="none" stroke="#D4A85B" stroke-width="1.6" stroke-dasharray="3 5"/>' +
      '<circle cx="110" cy="140" r="44" fill="none" stroke="#E8C27A" stroke-width="2.4"/>' +
      '<path d="M110 104 L120 132 L150 132 L126 149 L135 178 L110 160 L85 178 L94 149 L70 132 L100 132 Z" fill="#E8C27A"/>' +
      '<text x="110" y="262" text-anchor="middle" fill="#E8C27A" font-family="Georgia,serif" font-size="25" font-weight="700">丁未</text>' +
      '<text x="110" y="288" text-anchor="middle" fill="#D9BE92" font-family="sans-serif" font-size="11" letter-spacing="3">2027 · FORTUNE</text>' +
      '<circle cx="36" cy="36" r="4" fill="#D4A85B"/><circle cx="184" cy="36" r="4" fill="#D4A85B"/>' +
      '<circle cx="36" cy="294" r="4" fill="#D4A85B"/><circle cx="184" cy="294" r="4" fill="#D4A85B"/>' +
      "</svg>";
  }

  function starPath(cx, cy, r1, r2, n) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / n;
      var rr = i % 2 === 0 ? r1 : r2;
      pts.push((cx + Math.cos(ang) * rr).toFixed(1) + "," + (cy + Math.sin(ang) * rr).toFixed(1));
    }
    return "M" + pts.join(" L") + " Z";
  }

  function tarotMotif(id) {
    var gold = "#E8C27A", pale = "#F6E6CC", rose = "#C8607A", jade = "#7FB59C", blue = "#7E9FC2";
    switch (id) {
      case "lantern":
        return '<line x1="110" y1="78" x2="110" y2="112" stroke="' + gold + '" stroke-width="3"/>' +
          '<rect x="82" y="112" width="56" height="76" rx="16" fill="' + gold + '"/>' +
          '<rect x="76" y="108" width="68" height="10" rx="5" fill="' + pale + '"/><rect x="76" y="182" width="68" height="10" rx="5" fill="' + pale + '"/>' +
          '<ellipse cx="110" cy="150" rx="13" ry="20" fill="#FFF3DC"/><line x1="110" y1="192" x2="110" y2="214" stroke="' + gold + '" stroke-width="3"/>' +
          '<circle cx="66" cy="150" r="4" fill="' + gold + '"/><circle cx="154" cy="150" r="4" fill="' + gold + '"/>';
      case "star":
        return '<path d="' + starPath(110, 150, 44, 19, 5) + '" fill="' + gold + '"/>' +
          '<circle cx="58" cy="100" r="4" fill="' + pale + '"/><circle cx="162" cy="110" r="3" fill="' + pale + '"/>' +
          '<circle cx="72" cy="206" r="3" fill="' + pale + '"/><circle cx="152" cy="200" r="4" fill="' + pale + '"/>' +
          '<circle cx="110" cy="150" r="10" fill="#FFF3DC"/>';
      case "key":
        return '<circle cx="90" cy="126" r="28" fill="none" stroke="' + gold + '" stroke-width="10"/>' +
          '<line x1="112" y1="146" x2="158" y2="196" stroke="' + gold + '" stroke-width="10" stroke-linecap="round"/>' +
          '<line x1="140" y1="196" x2="152" y2="184" stroke="' + gold + '" stroke-width="8" stroke-linecap="round"/>' +
          '<line x1="152" y1="208" x2="164" y2="196" stroke="' + gold + '" stroke-width="8" stroke-linecap="round"/>';
      case "ferry":
        return '<path d="M54 178 Q110 214 166 178 L152 158 L68 158 Z" fill="' + gold + '"/>' +
          '<line x1="110" y1="108" x2="110" y2="158" stroke="' + pale + '" stroke-width="5"/>' +
          '<path d="M110 112 Q142 130 136 156 L110 156 Z" fill="' + pale + '"/>' +
          '<path d="M40 206 Q62 196 84 206 T128 206 T180 206" fill="none" stroke="' + blue + '" stroke-width="4"/>' +
          '<path d="M40 222 Q62 212 84 222 T128 222 T180 222" fill="none" stroke="' + blue + '" stroke-width="3" opacity="0.7"/>' +
          '<path d="M112 86 A20 20 0 1 1 92 112 A16 16 0 1 0 112 86" fill="' + gold + '"/>';
      case "blossom":
        return [0, 72, 144, 216, 288].map(function (deg) {
          return '<ellipse cx="110" cy="112" rx="17" ry="30" fill="' + rose + '" transform="rotate(' + deg + ' 110 150)"/>';
        }).join("") + '<circle cx="110" cy="150" r="13" fill="' + gold + '"/>' +
          '<line x1="110" y1="178" x2="110" y2="218" stroke="' + jade + '" stroke-width="5"/>' +
          '<path d="M110 202 Q134 190 140 210 Q120 220 110 210" fill="' + jade + '"/>';
      case "pine":
        return '<polygon points="110,86 152,140 68,140" fill="' + jade + '"/>' +
          '<polygon points="110,118 162,174 58,174" fill="' + jade + '"/>' +
          '<polygon points="110,150 172,208 48,208" fill="' + jade + '"/>' +
          '<rect x="102" y="206" width="16" height="24" rx="3" fill="' + gold + '"/>';
      case "moon":
        return '<circle cx="110" cy="148" r="54" fill="' + gold + '"/>' +
          '<circle cx="92" cy="130" r="10" fill="#F0D9A8"/><circle cx="128" cy="164" r="13" fill="#F0D9A8"/><circle cx="132" cy="120" r="6" fill="#F0D9A8"/>' +
          '<path d="' + starPath(168, 98, 9, 4, 4) + '" fill="' + pale + '"/>';
      case "coins":
        return '<circle cx="84" cy="150" r="30" fill="none" stroke="' + gold + '" stroke-width="9"/><rect x="74" y="140" width="20" height="20" fill="none" stroke="' + gold + '" stroke-width="6"/>' +
          '<circle cx="136" cy="150" r="30" fill="none" stroke="' + gold + '" stroke-width="9"/><rect x="126" y="140" width="20" height="20" fill="none" stroke="' + gold + '" stroke-width="6"/>';
      case "wind":
        return '<polygon points="30,210 86,134 132,210" fill="' + jade + '" opacity="0.85"/>' +
          '<polygon points="74,210 130,118 186,210" fill="' + gold + '" opacity="0.9"/>' +
          '<path d="M46 100 Q80 84 110 100 T170 96" fill="none" stroke="' + pale + '" stroke-width="4" stroke-linecap="round"/>' +
          '<path d="M58 122 Q84 110 108 122" fill="none" stroke="' + pale + '" stroke-width="3" stroke-linecap="round"/>';
      case "teacup":
        return '<path d="M66 142 L154 142 Q150 194 110 194 Q70 194 66 142 Z" fill="' + pale + '"/>' +
          '<path d="M154 150 Q178 152 172 172 Q168 184 150 180" fill="none" stroke="' + pale + '" stroke-width="7"/>' +
          '<ellipse cx="110" cy="204" rx="58" ry="9" fill="' + gold + '"/>' +
          '<path d="M92 124 Q84 108 94 94" fill="none" stroke="' + gold + '" stroke-width="4" stroke-linecap="round"/>' +
          '<path d="M112 124 Q104 106 114 90" fill="none" stroke="' + gold + '" stroke-width="4" stroke-linecap="round"/>' +
          '<path d="M132 124 Q124 108 134 94" fill="none" stroke="' + gold + '" stroke-width="4" stroke-linecap="round"/>';
      case "book":
        return '<path d="M46 118 Q78 104 110 122 Q142 104 174 118 L174 190 Q142 176 110 194 Q78 176 46 190 Z" fill="' + pale + '"/>' +
          '<line x1="110" y1="122" x2="110" y2="194" stroke="' + gold + '" stroke-width="3"/>' +
          '<line x1="62" y1="140" x2="98" y2="134" stroke="' + gold + '" stroke-width="3"/><line x1="62" y1="156" x2="98" y2="150" stroke="' + gold + '" stroke-width="3"/>' +
          '<line x1="122" y1="134" x2="158" y2="140" stroke="' + gold + '" stroke-width="3"/><line x1="122" y1="150" x2="158" y2="156" stroke="' + gold + '" stroke-width="3"/>' +
          '<path d="M150 96 Q170 104 176 128" fill="none" stroke="' + gold + '" stroke-width="5" stroke-linecap="round"/>';
      case "cat":
        return '<polygon points="74,118 82,84 102,106" fill="' + gold + '"/><polygon points="146,118 138,84 118,106" fill="' + gold + '"/>' +
          '<circle cx="110" cy="146" r="44" fill="' + gold + '"/>' +
          '<circle cx="94" cy="140" r="5" fill="#3E0D18"/><circle cx="126" cy="140" r="5" fill="#3E0D18"/>' +
          '<polygon points="110,152 104,160 116,160" fill="#3E0D18"/>' +
          '<path d="M94 164 Q110 174 126 164" fill="none" stroke="#3E0D18" stroke-width="3" stroke-linecap="round"/>' +
          '<line x1="72" y1="154" x2="48" y2="148" stroke="' + pale + '" stroke-width="2.5"/><line x1="72" y1="162" x2="48" y2="166" stroke="' + pale + '" stroke-width="2.5"/>' +
          '<line x1="148" y1="154" x2="172" y2="148" stroke="' + pale + '" stroke-width="2.5"/><line x1="148" y1="162" x2="172" y2="166" stroke="' + pale + '" stroke-width="2.5"/>';
      default:
        return '<circle cx="110" cy="150" r="40" fill="' + gold + '"/>';
    }
  }

  function tarotFrontSvg(card) {
    return '<svg viewBox="0 0 220 330" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="타로 카드 ' + card.name + '">' +
      '<defs><linearGradient id="tf1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF8E8"/><stop offset="1" stop-color="#F1DFBE"/></linearGradient></defs>' +
      '<rect x="0" y="0" width="220" height="330" rx="16" fill="url(#tf1)"/>' +
      '<rect x="10" y="10" width="200" height="310" rx="11" fill="none" stroke="#B9822F" stroke-width="2"/>' +
      '<rect x="18" y="18" width="184" height="294" rx="8" fill="none" stroke="#D4A85B" stroke-opacity="0.6" stroke-width="1"/>' +
      '<text x="110" y="52" text-anchor="middle" fill="#B9822F" font-family="Georgia,serif" font-size="15" letter-spacing="2">2027 · 丁未</text>' +
      tarotMotif(card.id) +
      '<text x="110" y="264" text-anchor="middle" fill="#5C1526" font-family="\'Noto Serif KR\',Batang,serif" font-size="21" font-weight="800">' + card.name + '</text>' +
      '<text x="110" y="288" text-anchor="middle" fill="#B9822F" font-family="Georgia,serif" font-size="11" letter-spacing="2">' + card.en.toUpperCase() + '</text>' +
      "</svg>";
  }

  function readTarotStore() {
    try {
      var raw = localStorage.getItem(LS_TAROT);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (obj && obj.date === todayKey() && typeof obj.index === "number" && obj.index >= 0 && obj.index < D.tarot.length) return obj;
    } catch (e) { /* noop */ }
    return null;
  }
  function writeTarotStore(index) {
    try { localStorage.setItem(LS_TAROT, JSON.stringify({ date: todayKey(), index: index })); } catch (e) { /* noop */ }
  }

  function showTarotCard(index, animate) {
    var card = D.tarot[index];
    state.tarotIndex = index;
    $("#tarot-front").innerHTML = tarotFrontSvg(card);
    var flip = $("#tarot-flip");
    if (animate) {
      setTimeout(function () { flip.classList.add("is-flipped"); flip.setAttribute("aria-pressed", "true"); }, 30);
    } else {
      flip.classList.add("is-flipped"); flip.setAttribute("aria-pressed", "true");
    }
    $("#tarot-info").innerHTML = '<p class="tarot-en">' + card.en + '</p><h4 class="tarot-name">' + card.name + '</h4>' +
      '<p class="tarot-advice">' + card.advice + '</p><span class="tarot-kw">오늘의 키워드 · ' + card.keyword + '</span>' +
      '<p class="tarot-hint" style="margin-top:10px">오늘의 카드는 뽑았어요. 내일 다시 만나요.</p>';
    $("#tarot-date").textContent = "오늘의 카드 · " + todayKey() + " (하루 한 장 · 이 브라우저에만 저장)";
  }

  function initTarot() {
    $("#tarot-back").innerHTML = tarotBackSvg();
    var flip = $("#tarot-flip");
    var stored = readTarotStore();
    if (stored) {
      showTarotCard(stored.index, false);
    } else {
      $("#tarot-date").textContent = "오늘의 카드 · " + todayKey() + " (하루 한 장 · 이 브라우저에만 저장)";
    }
    flip.addEventListener("click", function () {
      if (state.tarotIndex !== null) return;
      var idx = Math.floor(Math.random() * D.tarot.length);
      writeTarotStore(idx);
      showTarotCard(idx, true);
    });
  }

  // ------------------------------------------------------------ FAQ
  function initFaq() {
    $("#faq-list").innerHTML = D.faq.map(function (f, i) {
      return '<details class="faq-item"' + (i === 0 ? " open" : "") + '><summary>' + f.q + '</summary><p>' + f.a + '</p></details>';
    }).join("");
  }

  // ------------------------------------------------------------ 초기화
  function storeInput() {
    try {
      localStorage.setItem(LS_INPUT, JSON.stringify({ name: $("#in-name").value, birth: $("#in-birth").value, hour: $("#in-hour").value, gender: $("#in-gender").value }));
    } catch (e) { /* noop */ }
  }
  function restoreInput() {
    try {
      var raw = localStorage.getItem(LS_INPUT);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o.name) $("#in-name").value = o.name;
      if (o.birth) $("#in-birth").value = o.birth;
      if (o.hour && $("#in-hour").querySelector('option[value="' + o.hour + '"]')) $("#in-hour").value = o.hour;
      if (o.gender && $("#in-gender").querySelector('option[value="' + o.gender + '"]')) $("#in-gender").value = o.gender;
    } catch (e) { /* noop */ }
  }

  function init() {
    initTabs();
    initSelects();
    initFortuneForm();
    initZodiacGrid();
    initMonthStrip();
    initLoveForm();
    initTarot();
    initFaq();
    restoreInput();
    ["#in-name", "#in-birth", "#in-hour", "#in-gender"].forEach(function (s) {
      $(s).addEventListener("change", storeInput);
    });
    $("#btn-copy").addEventListener("click", copyShare);
    $("#btn-save-card").addEventListener("click", saveCard);
    $("#month-zodiac").value = "0";
    renderMonthly();
    window.__fortune = { state: state, shareText: shareText, drawResultCard: drawResultCard };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
