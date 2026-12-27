// Giao diện sáng / tối và các nền Vật lý cho màn hình chọn bài.
(function () {
  "use strict";

  var KEY_THEME = "lt-theme";   // "light" | "dark" | (không có = theo hệ thống)
  var KEY_BG = "lt-bg";

  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) {
    try {
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { /* trình duyệt chặn lưu: bỏ qua */ }
  }

  var root = document.documentElement;
  var body = document.body;
  var layer = document.getElementById("bg-layer");
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------------------------------------------------
  //  Sáng / tối
  // ---------------------------------------------------------
  function storedTheme() {
    var t = load(KEY_THEME);
    return (t === "light" || t === "dark") ? t : null;
  }
  function currentTheme() {
    return storedTheme() || ((mq && mq.matches) ? "dark" : "light");
  }

  var themeBtn = document.getElementById("theme-btn");
  var themeChoices = document.getElementById("theme-choices");

  function applyTheme() {
    root.setAttribute("data-theme", currentTheme());
    themeBtn.textContent = currentTheme() === "dark" ? "☀️" : "🌙";
    themeBtn.title = currentTheme() === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
    var st = storedTheme();
    Array.prototype.forEach.call(themeChoices.children, function (b) {
      var v = b.getAttribute("data-theme-choice");
      b.setAttribute("aria-pressed", String(v === "auto" ? st === null : v === st));
    });
    refreshBg();   // màu nền canvas phụ thuộc giao diện
  }

  function setTheme(v) {     // v: "light" | "dark" | "auto"
    save(KEY_THEME, v === "auto" ? null : v);
    applyTheme();
  }

  [["light", "☀️ Sáng"], ["dark", "🌙 Tối"], ["auto", "💻 Tự động"]].forEach(function (x) {
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("data-theme-choice", x[0]);
    b.textContent = x[1];
    b.onclick = function () { setTheme(x[0]); };
    themeChoices.appendChild(b);
  });

  themeBtn.onclick = function () { setTheme(currentTheme() === "dark" ? "light" : "dark"); };

  if (mq) {
    var onChange = function () { if (storedTheme() === null) applyTheme(); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  // ---------------------------------------------------------
  //  Nền Vật lý
  // ---------------------------------------------------------
  var NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function ink() {
    return getComputedStyle(layer).getPropertyValue("--ink").trim() || "37, 99, 235";
  }
  function rng(seed) {    // bộ số ngẫu nhiên cố định để bố cục không đổi mỗi lần tải
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var animFn = null;
  var raf = 0;

  function paused() { return document.hidden || body.getAttribute("data-screen") === "quiz"; }
  function loop(t) {
    raf = 0;
    if (!animFn || paused()) return;
    animFn(t);
    raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (raf || !animFn || paused() || reduceMotion) return;
    raf = requestAnimationFrame(loop);
  }
  document.addEventListener("visibilitychange", kick);
  document.addEventListener("lt-screen", kick);

  function makeCanvas() {
    var c = document.createElement("canvas");
    layer.appendChild(c);
    var ctx = c.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  // --- Công thức + chữ "VẬT LÝ" ---
  var FORMULAS = [
    "E = mc²", "F = ma", "v = λf", "pV = nRT", "ΔU = A + Q", "ε = −ΔΦ/Δt",
    "λ = h/p", "E = hf", "Φ = BS·cosα", "F = BIl·sinα", "W = ½mv²",
    "T = 2π√(l/g)", "Q = mcΔt", "N = N₀·2^(−t/T)", "ΔE = Δm·c²", "ΣF = ma",
    "Δx·Δp ≥ ħ/2", "I = U/R", "P = UI", "f = 1/T", "ω = 2π/T", "pV/T = const",
    "Ek = ½mv²", "Wđ = qEd", "n₁sini = n₂sinr", "U = Ed", "Z = √(R²+(ZL−ZC)²)",
    "ᴬ_Z X", "α  β  γ", "ψ", "∮B·dl = μ₀I", "∇·E = ρ/ε₀"
  ];

  function buildFormulas() {
    var w = window.innerWidth, h = window.innerHeight;
    var svg = svgEl("svg", { viewBox: "0 0 " + w + " " + h, preserveAspectRatio: "none" }, layer);
    var rand = rng(20261227);
    var cw = 200, ch = 120;
    var i = 0;
    for (var y = 20; y < h + ch; y += ch) {
      for (var x = -20; x < w + cw; x += cw) {
        var px = x + (rand() - 0.5) * 90 + (Math.floor(y / ch) % 2 ? cw / 2 : 0);
        var py = y + (rand() - 0.5) * 50;
        var size = 15 + Math.round(rand() * 17);
        var t = svgEl("text", {
          x: px, y: py,
          "font-size": size,
          "font-family": "Cambria Math, 'Times New Roman', serif",
          "font-style": "italic",
          fill: "#fff",
          "fill-opacity": (0.1 + rand() * 0.14).toFixed(2),
          transform: "rotate(" + Math.round((rand() - 0.5) * 50) + " " + px + " " + py + ")"
        }, svg);
        t.textContent = FORMULAS[i++ % FORMULAS.length];
      }
    }
    var big = Math.min(w * 0.22, 240);
    var title = svgEl("text", {
      x: w / 2, y: h * 0.56,
      "text-anchor": "middle",
      "font-size": big,
      "font-weight": 900,
      "font-family": "system-ui, 'Segoe UI', Arial, sans-serif",
      "letter-spacing": big * 0.04,
      fill: "#fff",
      "fill-opacity": 0.16,
      stroke: "#fff",
      "stroke-opacity": 0.35,
      "stroke-width": 2
    }, svg);
    title.textContent = "VẬT LÝ";
  }

  // --- Nguyên tử (electron quay quanh hạt nhân) ---
  function atom(svg, cx, cy, r, seed) {
    var rand = rng(seed);
    var g = svgEl("g", { transform: "translate(" + cx + " " + cy + ")" }, svg);
    var c = ink();
    var ry = r * 0.36;
    var path = "M " + r + " 0 A " + r + " " + ry + " 0 1 1 " + (-r) + " 0 A " + r + " " + ry + " 0 1 1 " + r + " 0";
    [0, 60, 120].forEach(function (angle, k) {
      var og = svgEl("g", { transform: "rotate(" + angle + ")" }, g);
      svgEl("ellipse", { cx: 0, cy: 0, rx: r, ry: ry, fill: "none", stroke: "rgba(" + c + ",0.35)", "stroke-width": 1.5 }, og);
      var e = svgEl("circle", { r: Math.max(4, r * 0.05), fill: "rgba(" + c + ",0.8)" }, og);
      var am = svgEl("animateMotion", {
        dur: (5 + k * 1.7 + rand() * 2).toFixed(1) + "s",
        begin: "-" + (rand() * 6).toFixed(1) + "s",
        repeatCount: "indefinite",
        path: path
      }, e);
      void am;
    });
    // hạt nhân: vài prôtôn / nơtron
    for (var i = 0; i < 6; i++) {
      var a = rand() * Math.PI * 2, d = rand() * r * 0.08;
      svgEl("circle", {
        cx: Math.cos(a) * d, cy: Math.sin(a) * d, r: r * 0.055,
        fill: i % 2 ? "rgba(" + c + ",0.75)" : "rgba(" + c + ",0.4)"
      }, g);
    }
  }
  function buildAtoms() {
    var w = window.innerWidth, h = window.innerHeight;
    var svg = svgEl("svg", { viewBox: "0 0 " + w + " " + h, preserveAspectRatio: "none" }, layer);
    var s = Math.min(w, h);
    atom(svg, w * 0.12, h * 0.22, s * 0.28, 1);
    atom(svg, w * 0.9, h * 0.68, s * 0.36, 2);
    atom(svg, w * 0.62, h * 0.08, s * 0.16, 3);
    atom(svg, w * 0.2, h * 0.88, s * 0.18, 4);
    if (reduceMotion) {
      Array.prototype.forEach.call(svg.querySelectorAll("animateMotion"), function (a) { a.parentNode.removeChild(a); });
    }
  }

  // --- Sóng ---
  function buildWaves() {
    var cv = makeCanvas();
    var ctx = cv.ctx, w = cv.w, h = cv.h;
    var c = ink();
    var waves = [
      { base: 0.62, amp: 38, k: 0.006, speed: 0.0006, phase: 0, alpha: 0.10 },
      { base: 0.70, amp: 30, k: 0.009, speed: -0.0009, phase: 1.5, alpha: 0.12 },
      { base: 0.78, amp: 24, k: 0.012, speed: 0.0012, phase: 3, alpha: 0.14 },
      { base: 0.86, amp: 18, k: 0.016, speed: -0.0015, phase: 4.5, alpha: 0.16 }
    ];
    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      waves.forEach(function (wv) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (var x = 0; x <= w; x += 6) {
          var y = h * wv.base + Math.sin(x * wv.k + t * wv.speed + wv.phase) * wv.amp +
                  Math.sin(x * wv.k * 2.3 + t * wv.speed * 1.4) * wv.amp * 0.3;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = "rgba(" + c + "," + wv.alpha + ")";
        ctx.fill();
        ctx.strokeStyle = "rgba(" + c + "," + (wv.alpha + 0.12) + ")";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }
    animFn = draw;
    draw(0);
  }

  // --- Hạt chuyển động và các đường nối ---
  function buildParticles() {
    var cv = makeCanvas();
    var ctx = cv.ctx, w = cv.w, h = cv.h;
    var c = ink();
    var n = Math.max(24, Math.min(80, Math.round(w * h / 16000)));
    var rand = rng(99);
    var ps = [];
    for (var i = 0; i < n; i++) {
      ps.push({
        x: rand() * w, y: rand() * h,
        vx: (rand() - 0.5) * 0.5, vy: (rand() - 0.5) * 0.5,
        r: 1.5 + rand() * 2
      });
    }
    var maxD = 130;
    function draw() {
      ctx.clearRect(0, 0, w, h);
      var i, j, p, q, dx, dy, d;
      for (i = 0; i < n; i++) {
        p = ps[i];
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
      }
      for (i = 0; i < n; i++) {
        p = ps[i];
        for (j = i + 1; j < n; j++) {
          q = ps[j];
          dx = p.x - q.x; dy = p.y - q.y;
          d = Math.sqrt(dx * dx + dy * dy);
          if (d < maxD) {
            ctx.strokeStyle = "rgba(" + c + "," + (0.28 * (1 - d / maxD)).toFixed(3) + ")";
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
      }
      ctx.fillStyle = "rgba(" + c + ",0.55)";
      for (i = 0; i < n; i++) {
        p = ps[i];
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    animFn = draw;
    draw();
  }

  // --- Giấy kẻ ô + đồ thị dao động ---
  function buildGrid() {
    var w = window.innerWidth, h = window.innerHeight;
    var svg = svgEl("svg", { viewBox: "0 0 " + w + " " + h, preserveAspectRatio: "none" }, layer);
    var c = ink();
    var cy = h * 0.5;
    svgEl("line", { x1: 0, y1: cy, x2: w, y2: cy, stroke: "rgba(" + c + ",0.5)", "stroke-width": 2 }, svg);
    svgEl("line", { x1: w * 0.08, y1: 0, x2: w * 0.08, y2: h, stroke: "rgba(" + c + ",0.5)", "stroke-width": 2 }, svg);
    var lbl = svgEl("text", { x: w - 26, y: cy - 8, fill: "rgba(" + c + ",0.7)", "font-size": 18, "font-style": "italic", "font-family": "serif" }, svg);
    lbl.textContent = "t";
    var lbl2 = svgEl("text", { x: w * 0.08 + 10, y: 24, fill: "rgba(" + c + ",0.7)", "font-size": 18, "font-style": "italic", "font-family": "serif" }, svg);
    lbl2.textContent = "x";
    function curve(fn, color, width) {
      var d = "";
      for (var x = 0; x <= w; x += 6) {
        var y = cy - fn(x);
        d += (x === 0 ? "M" : "L") + x + " " + y.toFixed(1) + " ";
      }
      var p = svgEl("path", { d: d, class: "bg-curve", stroke: "rgba(" + c + "," + color + ")" }, svg);
      p.style.strokeWidth = width;
    }
    var A = Math.min(h * 0.22, 150);
    curve(function (x) { return A * Math.sin(x / 70); }, 0.7, 2.5);
    curve(function (x) { return A * 0.7 * Math.cos(x / 70); }, 0.45, 2);
    curve(function (x) { return A * 1.3 * Math.exp(-x / (w * 0.45)) * Math.cos(x / 40); }, 0.35, 2);
  }

  var BACKGROUNDS = [
    { id: "none", name: "Trơn", build: null,
      swatch: "var(--surface)" },
    { id: "formulas", name: "Công thức", build: buildFormulas,
      swatch: "linear-gradient(135deg,#dc2626,#f59e0b)" },
    { id: "atoms", name: "Nguyên tử", build: buildAtoms,
      swatch: "radial-gradient(circle at 30% 30%,#7dd3fc,#1e3a8a)" },
    { id: "waves", name: "Sóng", build: buildWaves,
      swatch: "linear-gradient(180deg,#bae6fd,#0369a1)" },
    { id: "particles", name: "Hạt", build: buildParticles,
      swatch: "linear-gradient(160deg,#6366f1,#1e1b4b)" },
    { id: "grid", name: "Đồ thị", build: buildGrid,
      swatch: "linear-gradient(#e2e8f0 1px,transparent 1px) 0 0/10px 10px,linear-gradient(90deg,#e2e8f0 1px,#f8fafc 1px) 0 0/10px 10px" }
  ];

  function findBg(id) {
    for (var i = 0; i < BACKGROUNDS.length; i++) if (BACKGROUNDS[i].id === id) return BACKGROUNDS[i];
    return BACKGROUNDS[1];
  }

  var currentBg = findBg(load(KEY_BG) || "formulas");
  var bgChoices = document.getElementById("bg-choices");

  function refreshBg() {
    animFn = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    layer.innerHTML = "";
    body.setAttribute("data-bg", currentBg.id);
    if (currentBg.build) currentBg.build();
    Array.prototype.forEach.call(bgChoices.children, function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-bg-choice") === currentBg.id));
    });
    kick();
  }

  function setBg(id) {
    currentBg = findBg(id);
    save(KEY_BG, currentBg.id);
    refreshBg();
  }

  BACKGROUNDS.forEach(function (bg) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "bg-opt";
    b.setAttribute("data-bg-choice", bg.id);
    var sw = document.createElement("span");
    sw.className = "bg-swatch";
    sw.style.background = bg.swatch;
    var tx = document.createElement("span");
    tx.textContent = bg.name;
    b.appendChild(sw);
    b.appendChild(tx);
    b.onclick = function () { setBg(bg.id); };
    bgChoices.appendChild(b);
  });

  // dựng lại nền khi đổi kích thước cửa sổ
  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(refreshBg, 250);
  });

  // ---------------------------------------------------------
  //  Bảng chọn nền / giao diện
  // ---------------------------------------------------------
  var pop = document.getElementById("bg-pop");
  var bgBtn = document.getElementById("bg-btn");
  function togglePop(open) {
    var show = open === undefined ? pop.classList.contains("hidden") : open;
    pop.classList.toggle("hidden", !show);
    bgBtn.setAttribute("aria-expanded", String(show));
  }
  bgBtn.onclick = function (e) { e.stopPropagation(); togglePop(); };
  pop.addEventListener("click", function (e) { e.stopPropagation(); });
  document.addEventListener("click", function () { togglePop(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") togglePop(false); });
  document.addEventListener("lt-screen", function () { togglePop(false); });

  applyTheme();
})();
