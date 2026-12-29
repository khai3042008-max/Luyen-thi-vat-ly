(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  // Thêm văn bản vào một phần tử. Hỗ trợ ký hiệu chỉ số:
  //   ^{12}_{6}C  -> hạt nhân (số khối trên, số hiệu nguyên tử dưới)
  //   m_{p}  -> chỉ số dưới;  c^{2}  -> chỉ số trên
  function appendRich(parent, text) {
    text = String(text);
    var re = /\^\{([^}]*)\}(?:_\{([^}]*)\})?|_\{([^}]*)\}/g;
    var last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1] !== undefined && m[2] !== undefined) {
        var iso = document.createElement("span");
        iso.className = "iso";
        var top = document.createElement("span");
        top.textContent = m[1];
        var bottom = document.createElement("span");
        bottom.textContent = m[2];
        iso.appendChild(top);
        iso.appendChild(bottom);
        parent.appendChild(iso);
      } else if (m[1] !== undefined) {
        var sup = document.createElement("sup");
        sup.textContent = m[1];
        parent.appendChild(sup);
      } else {
        var sub = document.createElement("sub");
        sub.textContent = m[3];
        parent.appendChild(sub);
      }
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) appendRich(e, text);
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

  var MODE_LABELS = {
    practice: "Luyện tập tự do",
    exam: "Luyện thi thật"
  };

  var NOT_ANSWERED = "(Chưa trả lời)";

  var mode = "practice";
  var questions = [];
  var answers = [];   // answers[i] là đáp án người dùng cho câu thứ i
  var current = 0;

  // Chế độ thi thật: đánh dấu câu, thời gian làm từng câu, tên thí sinh
  var flags = [];
  var qTime = [];     // giây đã làm ở từng câu
  var qStart = 0;     // thời điểm bắt đầu xem câu hiện tại
  var examRunning = false;
  var studentName = "";

  // Đồng hồ đếm ngược (chỉ dùng ở chế độ thi thật)
  var timerId = null;
  var endTime = 0;
  var limitSeconds = 0;
  var timedOut = false;

  function showScreen(name) {
    ["select", "start", "quiz", "result"].forEach(function (s) {
      $("screen-" + s).classList.toggle("hidden", s !== name);
    });
    document.body.setAttribute("data-screen", name);
    document.dispatchEvent(new Event("lt-screen"));
    window.scrollTo(0, 0);
  }

  // ---------- Chấm điểm (dùng chung cho cả hai chế độ) ----------
  function boolText(v) {
    if (v === true) return "Đúng";
    if (v === false) return "Sai";
    return "—";
  }

  function formatNumber(n) {
    return String(n).replace(".", ",");
  }

  function parseNumber(s) {
    var raw = String(s).trim().replace(",", ".");
    if (raw === "") return NaN;
    return Number(raw);
  }

  // Câu đã được trả lời đầy đủ chưa?
  function isAnswered(q, a) {
    if (q.type === "multiple_choice") return !!a;
    if (q.type === "true_false") {
      if (!a) return false;
      return q.statements.every(function (s) { return a[s.id] === true || a[s.id] === false; });
    }
    if (q.type === "short_answer") return typeof a === "string" && a.trim() !== "";
    return false;
  }

  // Trả về { correct, user, expected }
  function grade(q, a) {
    if (q.type === "multiple_choice") {
      return {
        correct: a === q.answer,
        user: a ? a + ". " + q.options[a] : NOT_ANSWERED,
        expected: q.answer + ". " + q.options[q.answer]
      };
    }

    if (q.type === "true_false") {
      a = a || {};
      var anyPicked = q.statements.some(function (s) { return s.id in a; });
      var allOk = q.statements.every(function (s) { return a[s.id] === s.answer; });
      return {
        correct: allOk,
        user: anyPicked
          ? q.statements.map(function (s) { return s.id + ") " + boolText(a[s.id]); }).join(" · ")
          : NOT_ANSWERED,
        expected: q.statements.map(function (s) { return s.id + ") " + boolText(s.answer); }).join(" · ")
      };
    }

    // short_answer
    var raw = (typeof a === "string") ? a.trim() : "";
    var val = parseNumber(raw);
    var suffix = q.unit ? " " + q.unit : "";
    var valid = raw !== "" && !isNaN(val);
    return {
      correct: valid && Math.abs(val - q.answer) < 1e-6,
      user: raw === "" ? NOT_ANSWERED : (valid ? formatNumber(val) : raw) + suffix,
      expected: formatNumber(q.answer) + suffix
    };
  }

  // ---------- Đồng hồ đếm ngược ----------
  function formatTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  // Thời gian dạng m:ss (dùng cho thời gian làm từng câu)
  function formatMS(sec) {
    sec = Math.max(0, Math.floor(sec));
    var s = sec % 60;
    return Math.floor(sec / 60) + ":" + (s < 10 ? "0" : "") + s;
  }

  function tick() {
    var left = (endTime - Date.now()) / 1000;
    var txt = formatTime(left);
    ["timer", "timer-m"].forEach(function (id) {
      var t = $(id);
      t.textContent = txt;
      t.classList.toggle("warning", left <= 60);
    });
    $("q-time").textContent = formatMS((qTime[current] || 0) + (Date.now() - qStart) / 1000);
    if (left <= 0) {
      timedOut = true;
      showResults();   // hết giờ: tự động nộp bài
    }
  }

  function startTimer(minutes) {
    stopTimer();
    timedOut = false;
    limitSeconds = minutes * 60;
    endTime = Date.now() + limitSeconds * 1000;
    tick();
    timerId = setInterval(tick, 250);
  }

  // ---------- Danh mục chương / bài ----------
  // Mỗi file bài tự đăng ký dữ liệu vào window.QUIZ_DATA_FILES[đường dẫn file]
  window.QUIZ_DATA_FILES = window.QUIZ_DATA_FILES || {};

  var checkboxes = [];        // { cb, bai } theo thứ tự danh mục
  var selected = [];          // các bài đã tick: { ten, file }
  var selectedQuestions = []; // câu hỏi gộp của các bài đã chọn

  function updateSelection() {
    selected = checkboxes.filter(function (x) { return x.cb.checked; })
                         .map(function (x) { return x.bai; });
    $("select-summary").textContent = selected.length
      ? "Đã chọn " + selected.length + " bài"
      : "Chưa chọn bài nào";
    $("select-next").disabled = selected.length === 0;
    $("select-error").textContent = "";
  }

  // Mỗi mục trong một chương là:
  //   - một bài:  { ten, file }
  //   - hoặc một nhóm gồm nhiều bài kiểm tra:  { nhom, bai: [ { ten, file }, ... ] }
  function renderCatalog() {
    var box = $("catalog");
    box.innerHTML = "";
    checkboxes = [];

    QUIZ_CATALOG.forEach(function (c) {
      var det = el("details", "chapter");
      var sum = el("summary", "chapter-title");
      sum.appendChild(el("span", "", c.chuong));
      sum.appendChild(el("span", "chapter-count", c.bai.length ? c.bai.length + " bài" : "Đang cập nhật"));
      det.appendChild(sum);
      box.appendChild(det);

      if (!c.bai.length) {
        det.classList.add("empty-chapter");
        det.appendChild(el("p", "empty", "Chương này chưa có bài nào."));
        return;
      }
      det.open = true;

      var controllers = [];   // các ô "chọn cả ..." của chương này

      function sync() {
        controllers.forEach(function (k) {
          k.cb.checked = k.list.every(function (x) { return x.checked; });
        });
        updateSelection();
      }

      function makeAllRow(text, list) {
        var row = el("label", "bai-row all");
        var cb = el("input");
        cb.type = "checkbox";
        row.appendChild(cb);
        row.appendChild(el("span", "", text));
        cb.addEventListener("change", function () {
          list.forEach(function (x) { x.checked = cb.checked; });
          sync();
        });
        controllers.push({ cb: cb, list: list });
        return row;
      }

      function addLeaf(parent, bai, lists) {
        var row = el("label", "bai-row");
        var cb = el("input");
        cb.type = "checkbox";
        cb.value = bai.file;
        row.appendChild(cb);
        row.appendChild(el("span", "", bai.ten));
        parent.appendChild(row);
        lists.forEach(function (l) { l.push(cb); });
        checkboxes.push({ cb: cb, bai: bai });
        cb.addEventListener("change", sync);
      }

      var chapterCbs = [];
      det.appendChild(makeAllRow("Chọn cả chương", chapterCbs));

      c.bai.forEach(function (item) {
        if (item.bai) {
          var grp = el("div", "bai-group");
          grp.appendChild(el("div", "group-title", item.nhom));
          var groupCbs = [];
          grp.appendChild(makeAllRow("Chọn cả bài này", groupCbs));
          item.bai.forEach(function (b) {
            addLeaf(grp, { ten: b.ten, file: b.file, label: item.nhom + " – " + b.ten }, [chapterCbs, groupCbs]);
          });
          det.appendChild(grp);
        } else {
          addLeaf(det, { ten: item.ten, file: item.file, label: item.ten }, [chapterCbs]);
        }
      });
    });
    updateSelection();
  }

  // Tải file của một bài (chỉ tải khi cần)
  function loadQuiz(bai) {
    return new Promise(function (resolve, reject) {
      var cached = window.QUIZ_DATA_FILES[bai.file];
      if (cached) { resolve(cached); return; }
      var s = document.createElement("script");
      s.src = bai.file;
      s.onload = function () {
        var d = window.QUIZ_DATA_FILES[bai.file];
        if (d && d.questions) resolve(d);
        else reject(new Error("File " + bai.file + " không đúng định dạng."));
      };
      s.onerror = function () {
        reject(new Error("Không tải được " + bai.file + ". Hãy kiểm tra tên file và thư mục trên GitHub."));
      };
      document.head.appendChild(s);
    });
  }

  $("select-next").onclick = function () {
    var btn = $("select-next");
    btn.disabled = true;
    btn.textContent = "Đang tải...";
    $("select-error").textContent = "";

    Promise.all(selected.map(loadQuiz)).then(function (datas) {
      selectedQuestions = [];
      datas.forEach(function (d, i) {
        d.questions.forEach(function (q) {
          selectedQuestions.push(Object.assign({}, q, { _bai: selected[i].label }));
        });
      });

      $("start-info").textContent =
        "Đã chọn " + selected.length + " bài, tổng " + selectedQuestions.length +
        " câu hỏi. Điền thông tin và chọn chế độ làm bài.";
      var ul = $("chosen-list");
      ul.innerHTML = "";
      selected.forEach(function (b, i) {
        ul.appendChild(el("li", "", b.label + " · " + datas[i].questions.length + " câu"));
      });
      if (!timeTouched) $("time-minutes").value = String(suggestMinutes());
      $("name-hint").textContent = "";
      $("student-name").parentNode.classList.remove("invalid");
      updatePresets();
      updateTimeInfo();
      showScreen("start");
    }).catch(function (err) {
      $("select-error").textContent = err.message;
    }).then(function () {
      btn.textContent = "Tiếp tục";
      btn.disabled = selected.length === 0;
    });
  };

  $("back-btn").onclick = function () { showScreen("select"); };
  $("choose-other-btn").onclick = function () { showScreen("select"); };

  renderCatalog();

  // Nhớ tên thí sinh lần trước
  try { $("student-name").value = localStorage.getItem("lt-name") || ""; } catch (e) {}

  // Chỉ hiện ô chọn thời gian khi chọn chế độ thi thật; tên chỉ bắt buộc khi thi thật
  function updateModeUI() {
    var m = document.querySelector('input[name="mode"]:checked').value;
    $("time-setting").classList.toggle("hidden", m !== "exam");
    $("name-req").classList.toggle("hidden", m !== "exam");
    $("name-opt").classList.toggle("hidden", m === "exam");
    $("name-hint").textContent = "";
    $("student-name").parentNode.classList.remove("invalid");
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="mode"]'), function (r) {
    r.addEventListener("change", updateModeUI);
  });
  $("student-name").addEventListener("input", function () {
    $("name-hint").textContent = "";
    $("student-name").parentNode.classList.remove("invalid");
  });
  updateModeUI();

  // ----- Chọn thời gian -----
  var timeTouched = false;   // người dùng đã tự chỉnh thời gian chưa

  // Gợi ý: khoảng 1,2 phút cho mỗi câu, làm tròn lên bội của 5
  function suggestMinutes() {
    var n = selectedQuestions.length || 1;
    return Math.min(300, Math.max(5, Math.ceil(n * 1.2 / 5) * 5));
  }

  function minutesValue() {
    var v = Number($("time-minutes").value);
    return isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }

  function describeMinutes(m) {
    if (m < 60) return m + " phút";
    var h = Math.floor(m / 60), r = m % 60;
    return h + " giờ" + (r ? " " + r + " phút" : "");
  }

  function updatePresets() {
    var v = $("time-minutes").value;
    Array.prototype.forEach.call(document.querySelectorAll(".preset"), function (b) {
      b.classList.toggle("selected", b.getAttribute("data-min") === v);
    });
  }

  function updateTimeInfo() {
    var sg = suggestMinutes();
    var n = selectedQuestions.length;
    $("time-suggest").textContent = "💡 Gợi ý: " + describeMinutes(sg) + " cho " + n + " câu";
    var m = minutesValue();
    if (m >= 1 && m <= 300) {
      var end = new Date(Date.now() + m * 60000);
      var hh = ("0" + end.getHours()).slice(-2), mm = ("0" + end.getMinutes()).slice(-2);
      $("time-end").textContent = "⏰ " + describeMinutes(m) + " · nếu bắt đầu ngay, hết giờ lúc " + hh + ":" + mm;
    } else {
      $("time-end").textContent = "";
    }
  }

  function setMinutes(v, fromUser) {
    v = Math.max(1, Math.min(300, v));
    $("time-minutes").value = String(v);
    if (fromUser) timeTouched = true;
    $("time-hint").textContent = "";
    updatePresets();
    updateTimeInfo();
  }

  Array.prototype.forEach.call(document.querySelectorAll(".preset"), function (b) {
    b.onclick = function () { setMinutes(Number(b.getAttribute("data-min")), true); };
  });
  $("time-minus").onclick = function () { setMinutes((minutesValue() || 5) - 5, true); };
  $("time-plus").onclick = function () { setMinutes(minutesValue() + 5, true); };
  $("time-suggest").onclick = function () { setMinutes(suggestMinutes(), true); };
  $("time-minutes").addEventListener("input", function () {
    timeTouched = true;
    $("time-hint").textContent = "";
    updatePresets();
    updateTimeInfo();
  });
  updatePresets();

  $("start-btn").onclick = function () {
    mode = document.querySelector('input[name="mode"]:checked').value;

    // Thi thật: bắt buộc nhập họ tên thí sinh
    var typedName = $("student-name").value.replace(/\s+/g, " ").trim();
    $("student-name").value = typedName;
    if (mode === "exam" && !typedName) {
      $("name-hint").textContent = "Vui lòng nhập họ tên thí sinh trước khi bắt đầu thi.";
      var box = $("student-name").parentNode;
      box.classList.remove("invalid");
      void box.offsetWidth;          // để hiệu ứng rung chạy lại
      box.classList.add("invalid");
      $("student-name").focus();
      return;
    }
    $("name-hint").textContent = "";
    $("student-name").parentNode.classList.remove("invalid");
    if (typedName) { try { localStorage.setItem("lt-name", typedName); } catch (e) {} }

    var minutes = 0;
    if (mode === "exam") {
      var raw = $("time-minutes").value.trim();
      minutes = Number(raw);
      if (raw === "" || !isFinite(minutes) || Math.floor(minutes) !== minutes || minutes < 1 || minutes > 300) {
        $("time-hint").textContent = "Hãy nhập số phút là số nguyên từ 1 đến 300.";
        return;
      }
      $("time-hint").textContent = "";
    }

    questions = $("shuffle").checked ? shuffle(selectedQuestions) : selectedQuestions.slice();
    answers = questions.map(function () { return null; });
    flags = questions.map(function () { return false; });
    qTime = questions.map(function () { return 0; });
    current = 0;
    document.body.setAttribute("data-mode", mode);

    if (mode === "exam") {
      studentName = typedName;
      $("side-name").textContent = studentName;
      $("exam-title").textContent = selected.length === 1
        ? selected[0].label
        : selected.length + " bài · " + questions.length + " câu";
    }
    examRunning = mode === "exam";

    showScreen("quiz");
    qStart = Date.now();
    renderQuestion();
    if (mode === "exam") startTimer(minutes);
  };

  $("restart-btn").onclick = function () { showScreen("start"); };

  // Chế độ luyện tập: sang câu tiếp theo sau khi đã biết đúng/sai
  $("next-btn").onclick = function () {
    current++;
    if (current < questions.length) {
      renderQuestion();
    } else {
      showResults();
    }
  };

  // Chế độ thi thật: điều hướng và nộp bài
  $("prev-btn").onclick = function () { goTo(current - 1); };
  $("next-exam-btn").onclick = function () { goTo(current + 1); };

  function openSubmitModal() {
    var total = questions.length;
    var missing = [];
    questions.forEach(function (q, i) { if (!isAnswered(q, answers[i])) missing.push(i); });
    var flagged = flags.filter(Boolean).length;

    var body = $("modal-body");
    body.innerHTML = "";
    var stats = el("div", "modal-stats");
    [[total - missing.length, "Đã làm"], [missing.length, "Chưa làm"], [flagged, "Đã đánh dấu"]].forEach(function (x) {
      var d = el("div");
      d.appendChild(el("b", "", String(x[0])));
      d.appendChild(el("span", "", x[1]));
      stats.appendChild(d);
    });
    body.appendChild(stats);

    if (missing.length) {
      body.appendChild(el("p", "modal-missing", "Các câu chưa trả lời đầy đủ (bấm để quay lại câu đó):"));
      var list = el("div", "missing-list");
      missing.forEach(function (i) {
        var b = el("button", "", String(i + 1));
        b.type = "button";
        b.onclick = function () { closeModal(); goTo(i); };
        list.appendChild(b);
      });
      body.appendChild(list);
    } else {
      body.appendChild(el("p", "modal-missing", "Bạn đã trả lời tất cả các câu. Nộp bài và xem kết quả?"));
    }
    $("modal").classList.remove("hidden");
    $("modal-cancel").focus();
  }
  function closeModal() { $("modal").classList.add("hidden"); }

  $("submit-btn").onclick = openSubmitModal;
  $("submit-btn-m").onclick = openSubmitModal;
  $("modal-cancel").onclick = closeModal;
  $("modal-confirm").onclick = function () { closeModal(); showResults(); };
  $("modal").addEventListener("click", function (e) { if (e.target === $("modal")) closeModal(); });

  // Cộng dồn thời gian đã xem câu hiện tại (gọi trước khi đổi câu)
  function commitQTime() {
    if (mode === "exam" && questions.length) {
      qTime[current] = (qTime[current] || 0) + (Date.now() - qStart) / 1000;
    }
    qStart = Date.now();
  }

  function goTo(i) {
    if (i < 0 || i >= questions.length) return;
    commitQTime();
    current = i;
    renderQuestion();
  }

  function toggleFlag() {
    if (mode !== "exam") return;
    flags[current] = !flags[current];
    renderSide();
  }
  $("flag-btn").onclick = toggleFlag;

  // Cập nhật bảng bên phải: số câu, bảng số câu, tiến độ
  function renderSide() {
    var total = questions.length;
    var done = 0;
    var p = $("palette");
    p.innerHTML = "";
    questions.forEach(function (q, i) {
      var ok = isAnswered(q, answers[i]);
      if (ok) done++;
      var b = el("button", "palette-btn", String(i + 1));
      b.type = "button";
      b.title = "Câu " + (i + 1) + (flags[i] ? " (đã đánh dấu)" : "");
      if (ok) b.classList.add("answered");
      if (flags[i]) b.classList.add("flagged");
      if (i === current) b.classList.add("current");
      b.onclick = function () { goTo(i); };
      p.appendChild(b);
    });
    $("chip-total").textContent = total;
    $("chip-done").textContent = done;
    $("chip-flag").textContent = flags.filter(Boolean).length;
    $("done-text").textContent = done + "/" + total;
    var pct = total ? Math.round(done / total * 100) : 0;
    $("done-percent").textContent = pct + "%";
    $("done-bar").style.width = pct + "%";
    var f = $("flag-btn");
    f.setAttribute("aria-pressed", String(!!flags[current]));
  }

  // Sau mỗi lần chọn đáp án trong chế độ thi thật
  function onExamChange() {
    renderSide();
  }

  // ---------- Hiển thị câu hỏi ----------
  function renderQuestion() {
    var q = questions[current];
    var exam = mode === "exam";

    $("progress-text").textContent = "Câu " + (current + 1) + " / " + questions.length;
    $("q-num").textContent = String(current + 1);
    $("mode-label").textContent = MODE_LABELS[mode];
    $("type-label").textContent = TYPE_LABELS[q.type] || "";
    $("progress-bar").style.width = ((exam ? current + 1 : current) / questions.length * 100) + "%";
    $("feedback").className = "feedback hidden";
    $("feedback").textContent = "";
    $("next-btn").classList.add("hidden");
    $("next-btn").textContent = (current === questions.length - 1) ? "Xem kết quả" : "Câu tiếp theo";

    $("exam-bar").classList.toggle("hidden", !exam);
    $("exam-side").classList.toggle("hidden", !exam);
    $("exam-mbar").classList.toggle("hidden", !exam);
    $("flag-btn").classList.toggle("hidden", !exam);
    if (exam) {
      renderSide();
      $("prev-btn").disabled = current === 0;
      $("next-exam-btn").disabled = current === questions.length - 1;
      $("q-time").textContent = formatMS(qTime[current] || 0);
    }

    var area = $("question-area");
    area.innerHTML = "";
    area.appendChild(el("p", "question-text", q.question));

    if (q.type === "multiple_choice") (exam ? examMC : practiceMC)(q, area);
    else if (q.type === "true_false") (exam ? examTF : practiceTF)(q, area);
    else if (q.type === "short_answer") (exam ? examShort : practiceShort)(q, area);
  }

  // =====================================================
  //  CHẾ ĐỘ LUYỆN TẬP TỰ DO: biết đúng/sai ngay
  // =====================================================
  function practiceFinish(q, a) {
    answers[current] = a;
    var g = grade(q, a);

    var fb = $("feedback");
    fb.className = "feedback " + (g.correct ? "ok" : "bad");
    fb.textContent = "";
    fb.appendChild(el("div", "", g.correct ? "Chính xác!" : "Chưa đúng. Đáp án đúng: " + g.expected));
    if (q.explanation) fb.appendChild(el("div", "expl", q.explanation));

    $("progress-bar").style.width = ((current + 1) / questions.length * 100) + "%";
    $("next-btn").classList.remove("hidden");
    $("next-btn").focus();
  }

  function practiceMC(q, area) {
    var box = el("div", "options");
    var btns = {};
    var locked = false;

    Object.keys(q.options).forEach(function (key) {
      var b = el("button", "option");
      b.setAttribute("data-key", key);
      b.appendChild(el("span", "key", key));
      b.appendChild(el("span", "text", q.options[key]));
      b.onclick = function () {
        if (locked) return;
        locked = true;
        var ok = key === q.answer;
        b.classList.add(ok ? "correct" : "wrong");
        if (!ok) btns[q.answer].classList.add("correct");
        Object.keys(btns).forEach(function (k) { btns[k].disabled = true; });
        practiceFinish(q, key);
      };
      btns[key] = b;
      box.appendChild(b);
    });
    area.appendChild(box);
  }

  function practiceTF(q, area) {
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
      rows.forEach(function (r) {
        var ok = picks[r.s.id] === r.s.answer;
        r.row.classList.add(ok ? "correct" : "wrong");
        r.bT.disabled = true;
        r.bF.disabled = true;
        if (!ok) r.note.textContent = "Đáp án đúng: " + boolText(r.s.answer);
      });
      practiceFinish(q, picks);
    };
  }

  function practiceShort(q, area) {
    var locked = false;
    var wrap = el("div", "short-wrap");
    var input = el("input");
    input.type = "text";
    input.setAttribute("inputmode", "decimal");
    input.setAttribute("autocomplete", "off");
    input.placeholder = "Nhập đáp án";
    var checkBtn = el("button", "primary", "Kiểm tra");
    wrap.appendChild(input);
    if (q.unit) wrap.appendChild(el("span", "unit", q.unit));
    wrap.appendChild(checkBtn);
    area.appendChild(wrap);
    var hint = el("div", "input-hint");
    area.appendChild(hint);
    input.focus();

    function check() {
      if (locked) return;
      var raw = input.value.trim();
      if (isNaN(parseNumber(raw))) {
        hint.textContent = "Hãy nhập một số (có thể dùng dấu phẩy hoặc dấu chấm).";
        return;
      }
      hint.textContent = "";
      locked = true;
      input.disabled = true;
      checkBtn.disabled = true;
      practiceFinish(q, raw);
    }

    checkBtn.onclick = check;
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") check();
    });
  }

  // =====================================================
  //  CHẾ ĐỘ THI THẬT: không báo đúng/sai, được sửa đáp án
  // =====================================================
  function examMC(q, area) {
    var idx = current;
    var box = el("div", "options");
    var btns = {};

    Object.keys(q.options).forEach(function (key) {
      var b = el("button", "option");
      b.type = "button";
      b.setAttribute("data-key", key);
      b.appendChild(el("span", "key", key));
      b.appendChild(el("span", "text", q.options[key]));
      if (answers[idx] === key) b.classList.add("selected");
      b.onclick = function () {
        answers[idx] = key;
        Object.keys(btns).forEach(function (k) {
          btns[k].classList.toggle("selected", k === key);
        });
        onExamChange();
      };
      btns[key] = b;
      box.appendChild(b);
    });
    area.appendChild(box);
  }

  function examTF(q, area) {
    var idx = current;
    var saved = answers[idx] || {};
    var table = el("div", "tf-table");
    var head = el("div", "tf-head");
    head.appendChild(el("span", "", "Mệnh đề"));
    head.appendChild(el("span", "", "Đúng"));
    head.appendChild(el("span", "", "Sai"));
    table.appendChild(head);

    q.statements.forEach(function (s) {
      var line = el("div", "tf-line");
      line.appendChild(el("div", "tf-text", s.id + ") " + s.text));
      var cT = el("div", "tf-cell");
      var cF = el("div", "tf-cell");
      var bT = el("button", "radio");
      var bF = el("button", "radio");
      bT.type = "button"; bF.type = "button";
      bT.setAttribute("aria-label", "Câu " + s.id + ": Đúng");
      bF.setAttribute("aria-label", "Câu " + s.id + ": Sai");
      function paint(val) {
        bT.setAttribute("aria-pressed", String(val === true));
        bF.setAttribute("aria-pressed", String(val === false));
      }
      paint(saved[s.id]);

      function pick(val) {
        var cur = answers[idx] || {};
        cur[s.id] = val;
        answers[idx] = cur;
        paint(val);
        onExamChange();
      }
      bT.onclick = function () { pick(true); };
      bF.onclick = function () { pick(false); };

      cT.appendChild(bT);
      cF.appendChild(bF);
      line.appendChild(cT);
      line.appendChild(cF);
      table.appendChild(line);
    });
    area.appendChild(table);
  }

  function examShort(q, area) {
    var idx = current;
    var wrap = el("div", "short-wrap");
    var input = el("input");
    input.type = "text";
    input.setAttribute("inputmode", "decimal");
    input.setAttribute("autocomplete", "off");
    input.placeholder = "Nhập đáp án";
    input.value = typeof answers[idx] === "string" ? answers[idx] : "";
    wrap.appendChild(input);
    if (q.unit) wrap.appendChild(el("span", "unit", q.unit));
    area.appendChild(wrap);

    input.addEventListener("input", function () {
      answers[idx] = input.value;
      onExamChange();
    });
  }

  // ---------- Kết quả ----------
  function reviewItem(r, index) {
    var item = el("div", "review-item " + (r.correct ? "ok" : "bad"));
    item.appendChild(el("div", "r-title", "Câu " + index + " · " + (TYPE_LABELS[r.q.type] || "")));
    if (selected.length > 1 && r.q._bai) item.appendChild(el("div", "r-src", r.q._bai));
    item.appendChild(el("div", "r-q", r.q.question));
    var u = el("div", "r-line");
    u.appendChild(el("b", "", "Bạn chọn: "));
    appendRich(u, r.user);
    item.appendChild(u);
    if (!r.correct) {
      var e = el("div", "r-line");
      e.appendChild(el("b", "", "Đáp án đúng: "));
      appendRich(e, r.expected);
      item.appendChild(e);
    }
    if (r.q.explanation) {
      item.appendChild(el("div", "r-line", "Giải thích: " + r.q.explanation));
    }
    if (r.time !== undefined) {
      item.appendChild(el("div", "r-line muted small", "Thời gian làm câu này: " + formatMS(r.time)));
    }
    return item;
  }

  function celebrate() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var colors = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"];
    for (var i = 0; i < 70; i++) {
      var c = el("span", "confetti");
      c.style.left = Math.random() * 100 + "vw";
      c.style.background = colors[i % colors.length];
      c.style.animationDuration = (2.5 + Math.random() * 2.5) + "s";
      c.style.animationDelay = (Math.random() * 0.8) + "s";
      document.body.appendChild(c);
      setTimeout((function (n) { return function () { if (n.parentNode) n.parentNode.removeChild(n); }; })(c), 6500);
    }
  }

  function scoreMessage(pct) {
    if (pct >= 90) return "🏆 Xuất sắc!";
    if (pct >= 80) return "🎉 Rất tốt!";
    if (pct >= 65) return "👍 Khá tốt, cố thêm chút nữa nhé!";
    if (pct >= 50) return "💪 Đạt yêu cầu, hãy ôn lại các câu sai.";
    return "📚 Đừng nản, xem lại các câu sai rồi làm lại nhé!";
  }

  function showResults() {
    commitQTime();
    examRunning = false;
    closeModal();
    stopTimer();
    var results = questions.map(function (q, i) {
      var g = grade(q, answers[i]);
      if (mode === "exam") g.time = qTime[i] || 0;
      g.q = q;
      g.answered = isAnswered(q, answers[i]);
      return g;
    });

    var correct = results.filter(function (r) { return r.correct; });
    var wrong = results.filter(function (r) { return !r.correct; });
    var unanswered = results.filter(function (r) { return !r.answered; }).length;
    var total = results.length;

    var modeText = "Chế độ: " + MODE_LABELS[mode];
    if (mode === "exam") {
      if (studentName) modeText += " · Thí sinh: " + studentName;
      var used = Math.min(limitSeconds, Math.round(limitSeconds - (endTime - Date.now()) / 1000));
      modeText += " · Thời gian làm bài: " + formatTime(used) + " / " + formatTime(limitSeconds);
      if (timedOut) modeText += " · Hết giờ, bài được nộp tự động";
    }
    $("result-mode").textContent = modeText;
    $("score-text").textContent = correct.length + " / " + total;
    var pctAll = Math.round(correct.length / total * 100);
    $("score-msg").textContent = scoreMessage(pctAll);
    $("score-detail").textContent =
      "Đúng " + correct.length + " câu, sai " + wrong.length + " câu (" +
      Math.round(correct.length / total * 100) + "%)" +
      (unanswered ? ", trong đó " + unanswered + " câu chưa trả lời đầy đủ." : ".");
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
    if (pctAll >= 80) celebrate();
  }

  // ---------- Phím tắt ----------
  window.addEventListener("beforeunload", function (e) {
    if (examRunning) { e.preventDefault(); e.returnValue = ""; }
  });

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$("modal").classList.contains("hidden")) {
      if (e.key === "Escape") closeModal();
      return;
    }
    if (document.body.getAttribute("data-screen") !== "quiz") return;
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    var k = e.key;
    if (mode === "exam") {
      if (k === "ArrowRight") { goTo(current + 1); e.preventDefault(); return; }
      if (k === "ArrowLeft") { goTo(current - 1); e.preventDefault(); return; }
      if (k === "f" || k === "F") { toggleFlag(); return; }
    }
    var letter = null;
    if (/^[a-dA-D]$/.test(k)) letter = k.toUpperCase();
    else if (/^[1-4]$/.test(k)) letter = "ABCD".charAt(Number(k) - 1);
    if (letter) {
      var btn = document.querySelector('#question-area .option[data-key="' + letter + '"]');
      if (btn && !btn.disabled) btn.click();
    }
  });

  showScreen("select");
})();
