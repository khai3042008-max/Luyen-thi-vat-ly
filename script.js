(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var TYPE_LABELS = {
    multiple_choice: "Trắc nghiệm",
    true_false: "Đúng / Sai",
    short_answer: "Trả lời ngắn"
  };

  var questions = [];
  var current = 0;
  var results = [];

  function showScreen(name) {
    ["start", "quiz", "result"].forEach(function (s) {
      $("screen-" + s).classList.toggle("hidden", s !== name);
    });
    window.scrollTo(0, 0);
  }

  // ---------- Khởi tạo ----------
  $("quiz-title").textContent = QUIZ_DATA.title;
  $("quiz-subtitle").textContent = "Môn " + QUIZ_DATA.subject;
  $("start-info").textContent = "Bài gồm " + QUIZ_DATA.questions.length + " câu hỏi.";

  $("start-btn").onclick = function () {
    questions = $("shuffle").checked ? shuffle(QUIZ_DATA.questions) : QUIZ_DATA.questions.slice();
    current = 0;
    results = [];
    showScreen("quiz");
    renderQuestion();
  };

  $("restart-btn").onclick = function () { showScreen("start"); };

  $("next-btn").onclick = function () {
    current++;
    if (current < questions.length) {
      renderQuestion();
    } else {
      showResults();
    }
  };

  // ---------- Hiển thị câu hỏi ----------
  function renderQuestion() {
    var q = questions[current];
    $("progress-text").textContent = "Câu " + (current + 1) + " / " + questions.length;
    $("type-label").textContent = TYPE_LABELS[q.type] || "";
    $("progress-bar").style.width = (current / questions.length * 100) + "%";
    $("feedback").className = "feedback hidden";
    $("feedback").textContent = "";
    $("next-btn").classList.add("hidden");
    $("next-btn").textContent = (current === questions.length - 1) ? "Xem kết quả" : "Câu tiếp theo";

    var area = $("question-area");
    area.innerHTML = "";
    area.appendChild(el("p", "question-text", q.question));

    if (q.type === "multiple_choice") renderMC(q, area);
    else if (q.type === "true_false") renderTF(q, area);
    else if (q.type === "short_answer") renderShort(q, area);
  }

  function finish(q, ok, userText, expectedText) {
    results.push({ q: q, correct: ok, user: userText, expected: expectedText });

    var fb = $("feedback");
    fb.className = "feedback " + (ok ? "ok" : "bad");
    fb.textContent = "";
    fb.appendChild(el("div", "", ok ? "Chính xác!" : "Chưa đúng. Đáp án đúng: " + expectedText));
    if (q.explanation) fb.appendChild(el("div", "expl", q.explanation));

    $("progress-bar").style.width = ((current + 1) / questions.length * 100) + "%";
    $("next-btn").classList.remove("hidden");
    $("next-btn").focus();
  }

  // --- Trắc nghiệm ---
  function renderMC(q, area) {
    var box = el("div", "options");
    var btns = {};
    var locked = false;

    Object.keys(q.options).forEach(function (key) {
      var b = el("button", "option");
      b.appendChild(el("span", "key", key));
      b.appendChild(el("span", "text", q.options[key]));
      b.onclick = function () {
        if (locked) return;
        locked = true;
        var ok = key === q.answer;
        b.classList.add(ok ? "correct" : "wrong");
        if (!ok) btns[q.answer].classList.add("correct");
        Object.keys(btns).forEach(function (k) { btns[k].disabled = true; });
        finish(
          q, ok,
          key + ". " + q.options[key],
          q.answer + ". " + q.options[q.answer]
        );
      };
      btns[key] = b;
      box.appendChild(b);
    });
    area.appendChild(box);
  }

  // --- Đúng / Sai ---
  function boolText(v) { return v ? "Đúng" : "Sai"; }

  function renderTF(q, area) {
    var picks = {};
    var locked = false;
    var checkBtn = el("button", "primary", "Kiểm tra");
    checkBtn.disabled = true;
    var rows = [];

    q.statements.forEach(function (s) {
      var row = el("div", "tf-row");
      row.appendChild(el("div", "tf-text", s.id + ") " + s.text));
      var choices = el("div", "tf-choices");
      var bT = el("button", "choice", "Đúng");
      var bF = el("button", "choice", "Sai");
      var note = el("span", "tf-note");

      function pick(val) {
        if (locked) return;
        picks[s.id] = val;
        bT.classList.toggle("selected", val === true);
        bF.classList.toggle("selected", val === false);
        checkBtn.disabled = Object.keys(picks).length < q.statements.length;
      }
      bT.onclick = function () { pick(true); };
      bF.onclick = function () { pick(false); };

      choices.appendChild(bT);
      choices.appendChild(bF);
      choices.appendChild(note);
      row.appendChild(choices);
      area.appendChild(row);
      rows.push({ s: s, row: row, bT: bT, bF: bF, note: note });
    });

    var wrap = el("div", "actions-inline");
    wrap.appendChild(checkBtn);
    area.appendChild(wrap);

    checkBtn.onclick = function () {
      if (locked) return;
      locked = true;
      checkBtn.disabled = true;
      var allOk = true;
      rows.forEach(function (r) {
        var ok = picks[r.s.id] === r.s.answer;
        if (!ok) allOk = false;
        r.row.classList.add(ok ? "correct" : "wrong");
        r.bT.disabled = true;
        r.bF.disabled = true;
        if (!ok) r.note.textContent = "Đáp án đúng: " + boolText(r.s.answer);
      });
      var userText = q.statements.map(function (s) {
        return s.id + ") " + boolText(picks[s.id]);
      }).join(" · ");
      var expectedText = q.statements.map(function (s) {
        return s.id + ") " + boolText(s.answer);
      }).join(" · ");
      finish(q, allOk, userText, expectedText);
    };
  }

  // --- Trả lời ngắn ---
  function formatNumber(n) {
    return String(n).replace(".", ",");
  }

  function renderShort(q, area) {
    var locked = false;
    var wrap = el("div", "short-wrap");
    var input = el("input");
    input.type = "text";
    input.setAttribute("inputmode", "decimal");
    input.setAttribute("autocomplete", "off");
    input.placeholder = "Nhập đáp án";
    var unit = el("span", "unit", q.unit || "");
    var checkBtn = el("button", "primary", "Kiểm tra");
    wrap.appendChild(input);
    if (q.unit) wrap.appendChild(unit);
    wrap.appendChild(checkBtn);
    area.appendChild(wrap);
    var hint = el("div", "input-hint");
    area.appendChild(hint);
    input.focus();

    function check() {
      if (locked) return;
      var raw = input.value.trim().replace(",", ".");
      var val = Number(raw);
      if (raw === "" || isNaN(val)) {
        hint.textContent = "Hãy nhập một số (có thể dùng dấu phẩy hoặc dấu chấm).";
        return;
      }
      hint.textContent = "";
      locked = true;
      input.disabled = true;
      checkBtn.disabled = true;
      var ok = Math.abs(val - q.answer) < 1e-6;
      var suffix = q.unit ? " " + q.unit : "";
      finish(q, ok, formatNumber(val) + suffix, formatNumber(q.answer) + suffix);
    }

    checkBtn.onclick = check;
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") check();
    });
  }

  // ---------- Kết quả ----------
  function reviewItem(r, index) {
    var item = el("div", "review-item " + (r.correct ? "ok" : "bad"));
    item.appendChild(el("div", "r-title", "Câu " + index + " · " + (TYPE_LABELS[r.q.type] || "")));
    item.appendChild(el("div", "r-q", r.q.question));
    var u = el("div", "r-line");
    u.appendChild(el("b", "", "Bạn chọn: "));
    u.appendChild(document.createTextNode(r.user));
    item.appendChild(u);
    if (!r.correct) {
      var e = el("div", "r-line");
      e.appendChild(el("b", "", "Đáp án đúng: "));
      e.appendChild(document.createTextNode(r.expected));
      item.appendChild(e);
    }
    return item;
  }

  function showResults() {
    var correct = results.filter(function (r) { return r.correct; });
    var wrong = results.filter(function (r) { return !r.correct; });
    var total = results.length;

    $("score-text").textContent = correct.length + " / " + total;
    $("score-detail").textContent =
      "Đúng " + correct.length + " câu, sai " + wrong.length + " câu (" +
      Math.round(correct.length / total * 100) + "%).";
    $("correct-count").textContent = correct.length;
    $("wrong-count").textContent = wrong.length;

    var cl = $("correct-list");
    var wl = $("wrong-list");
    cl.innerHTML = "";
    wl.innerHTML = "";

    results.forEach(function (r, i) {
      (r.correct ? cl : wl).appendChild(reviewItem(r, i + 1));
    });
    if (!correct.length) cl.appendChild(el("p", "empty", "Chưa có câu nào đúng."));
    if (!wrong.length) wl.appendChild(el("p", "empty", "Tuyệt vời, bạn không sai câu nào!"));

    showScreen("result");
  }

  showScreen("start");
})();
