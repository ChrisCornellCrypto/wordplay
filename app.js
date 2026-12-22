(() => {
  "use strict";
  const KEY = "wordgame.v1";
  // easy: extra guesses. normal: classic. hard: revealed hints must be reused.
  const MODES = { easy: { max: 8, hard: false }, normal: { max: 6, hard: false }, hard: { max: 6, hard: true } };
  const $ = (id) => document.getElementById(id);

  // ---------- storage ----------
  const blank = () => ({ len: 5, mode: "normal", game: null, stats: { cur: 0, best: 0, wins: [] } });
  let store = blank();
  try { store = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  // ---------- rules ----------
  const valid = {};
  const isValid = (len, w) => {
    if (!valid[len]) valid[len] = new Set([...WORDS.answers[len], ...WORDS.extra[len]]);
    return valid[len].has(w);
  };

  // Returns array of "g" (right spot), "y" (elsewhere), "x" (absent). Handles repeated letters.
  function score(guess, answer) {
    const res = Array(guess.length).fill("x");
    const left = {};
    for (let i = 0; i < answer.length; i++) {
      if (guess[i] === answer[i]) res[i] = "g";
      else left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (let i = 0; i < guess.length; i++) {
      if (res[i] === "g") continue;
      if (left[guess[i]] > 0) { res[i] = "y"; left[guess[i]]--; }
    }
    return res;
  }

  // Hard mode: returns an error string if `word` ignores a hint from earlier guesses.
  const ord = (n) => n + (["th", "st", "nd", "rd"][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]);
  function hardError(word) {
    const g = store.game;
    for (const prev of g.guesses) {
      const res = score(prev, g.answer), need = {};
      for (let i = 0; i < prev.length; i++) {
        if (res[i] === "g" && word[i] !== prev[i]) return ord(i + 1) + " letter must be " + prev[i].toUpperCase();
        if (res[i] !== "x") need[prev[i]] = (need[prev[i]] || 0) + 1;
      }
      for (const ch in need) {
        if (word.split(ch).length - 1 < need[ch]) return "guess must contain " + ch.toUpperCase();
      }
    }
    return "";
  }

  function newGame(len, mode) {
    const list = WORDS.answers[len];
    store.len = len;
    store.mode = mode || store.mode;
    store.game = {
      answer: list[Math.floor(Math.random() * list.length)],
      guesses: [], status: "playing", max: MODES[store.mode].max, hint: null,
    };
    save();
  }

  // Reveal one letter of the answer the player hasn't found yet.
  function giveHint() {
    const g = store.game;
    if (g.status !== "playing" || g.hint !== null) return;
    const found = new Set();
    g.guesses.forEach((w) => w.split("").forEach((c, i) => { if (c === g.answer[i]) found.add(i); }));
    const open = [];
    for (let i = 0; i < g.answer.length; i++) if (!found.has(i)) open.push(i);
    if (!open.length) return;
    g.hint = open[Math.floor(Math.random() * open.length)];
    save();
    $("msg").textContent = hintText();
    $("hint").hidden = true;
    paintCurrent();
  }
  const hintText = () => {
    const g = store.game;
    return g.hint === null ? "" : "letter " + (g.hint + 1) + " is " + g.answer[g.hint].toUpperCase();
  };

  // ---------- stats ----------
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  function weekStart(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
    return x;
  }
  function record(won) {
    const s = store.stats;
    s.played = (s.played || 0) + 1;
    if (won) { s.won = (s.won || 0) + 1; }
    if (won) { s.cur++; s.best = Math.max(s.best, s.cur); s.wins.push(ymd(new Date())); }
    else s.cur = 0;
  }
  const ICON = {
    flame: '<svg viewBox="0 0 24 24"><path d="M13 2s1 4-2 7c-2 2-4 3.5-4 7a6 6 0 0 0 12 0c0-3-1.5-4.500-2.5-6 0 2-1 3-2 3 1-4-.5-8-1.5-11z"/></svg>',
    crown: '<svg viewBox="0 0 24 24"><path d="M3 7l4.500 4L12 4l4.500 7L21 7l-2 11H5zm2 13h14v2H5z"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><path d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zM5 9v10h14V9z"/></svg>',
  };
  function numbers() {
    const s = store.stats, now = new Date();
    const wk = ymd(weekStart(now)), mo = ymd(now).slice(0, 7);
    return {
      cur: s.cur, best: s.best,
      week: s.wins.filter((d) => d >= wk).length,
      month: s.wins.filter((d) => d.slice(0, 7) === mo).length,
      played: s.played || 0, won: s.won || 0,
    };
  }
  function renderStats() {
    const n = numbers();
    const cell = (icon, label, v) => `<div class="stat">${ICON[icon]}<div><b>${v}</b><small>${label}</small></div></div>`;
    $("stats").innerHTML = cell("flame", "streak", n.cur) + cell("crown", "best", n.best) + cell("cal", "week", n.week) + cell("cal", "month", n.month);
  }

  // ---------- popups ----------
  function openModal(html, closeLabel) {
    $("card").innerHTML = html + '<button class="close" id="closeModal">' + (closeLabel || "close") + "</button>";
    $("modal").hidden = false;
    $("closeModal").onclick = closeModal;
  }
  function closeModal() { $("modal").hidden = true; }
  // Start a fresh word any time. If a game is in progress with guesses, confirm first.
  function requestNewWord() {
    const g = store.game;
    if (busy) return;
    if (g.status === "playing" && g.guesses.length > 0) {
      openModal('<h2>New word?</h2><p style="margin:0 0 12px;color:var(--dim)">This game won\'t count toward your streak.</p>' +
        '<button class="opt on" id="confirmNew"><b>new word</b></button>', "keep playing");
      $("confirmNew").onclick = () => { closeModal(); newGame(store.len); build(); };
    } else { newGame(store.len); build(); }
  }
  function openSettings() {
    const rows = [["easy", "8 guesses"], ["normal", "6 guesses"], ["hard", "6 guesses, and you must reuse every hint"]];
    openModal("<h2>Difficulty</h2>" + rows.map(([m, d]) =>
      `<button class="opt${m === store.mode ? " on" : ""}" data-m="${m}"><b>${m}</b><small>${d}</small></button>`).join("") +
      '<small style="color:var(--dim)">Changing it starts a new word.</small>');
    document.querySelectorAll("#card .opt").forEach((b) => {
      b.onclick = () => { closeModal(); if (b.dataset.m !== store.mode) { newGame(store.len, b.dataset.m); build(); } };
    });
  }
  function openStats() {
    const n = numbers(), pct = n.played ? Math.round((n.won / n.played) * 100) : 0;
    const box = (l, v) => `<div><b>${v}</b><small>${l}</small></div>`;
    openModal("<h2>Stats</h2><div class=\"grid\">" + box("current streak", n.cur) + box("best streak", n.best) +
      box("wins this week", n.week) + box("wins this month", n.month) + box("games", n.played) + box("win rate", pct + "%") + "</div>");
  }

  // ---------- UI ----------
  let current = "";
  let busy = false;
  const rows = [];
  const keyEls = {};
  const maxGuesses = () => store.game.max;

  function renderPills() {
    const nav = $("lengths");
    nav.innerHTML = "";
    for (let n = 4; n <= 7; n++) {
      const b = document.createElement("button");
      b.textContent = n;
      b.className = n === store.len ? "on" : "";
      b.title = n + " letters";
      b.onclick = () => { if (n !== store.len) { newGame(n); build(); } };
      nav.appendChild(b);
    }
  }

  function sizeTiles() {
    const len = store.len, max = maxGuesses();
    const wrap = $("boardwrap");
    const w = Math.min(wrap.clientWidth || window.innerWidth, 560) - 8;
    const h = (wrap.clientHeight || 300) - 4;
    const ts = Math.max(24, Math.min(80, Math.floor((w - 8 * (len - 1)) / len), Math.floor((h - 8 * (max - 1)) / max)));
    document.documentElement.style.setProperty("--ts", ts + "px");
  }

  function build() {
    renderPills();
    sizeTiles();
    const board = $("board");
    board.innerHTML = "";
    rows.length = 0;
    for (let r = 0; r < maxGuesses(); r++) {
      const row = document.createElement("div");
      row.className = "row";
      row.style.gridTemplateColumns = `repeat(${store.len}, var(--ts))`;
      const tiles = [];
      for (let c = 0; c < store.len; c++) {
        const t = document.createElement("div");
        t.className = "tile";
        row.appendChild(t);
        tiles.push(t);
      }
      board.appendChild(row);
      rows.push({ row, tiles });
    }
    const g = store.game;
    g.guesses.forEach((w, r) => paintRow(r, w, score(w, g.answer)));
    current = "";
    paintCurrent();
    paintKeys();
    $("msg").textContent = idleMsg();
    syncButtons();
    renderStats();
    sizeTiles(); // re-measure now that stats/buttons are rendered
  }

  const idleMsg = () => {
    const g = store.game;
    return g.status === "won" ? "nice!" : g.status === "lost" ? g.answer : hintText();
  };
  function syncButtons() {
    const g = store.game;
    $("next").hidden = g.status === "playing";
    $("hint").hidden = g.status !== "playing" || g.hint !== null;
    $("submit").hidden = g.status !== "playing";
    $("submit").classList.toggle("ready", g.status === "playing" && current.length === store.len);
  }

  function paintRow(r, word, res, animate) {
    rows[r].tiles.forEach((t, i) => {
      t.textContent = word[i];
      t.className = "tile " + res[i] + (animate ? " flip" : "");
      t.style.animationDelay = animate ? i * 0.25 + "s" : "";
    });
  }

  function paintCurrent() {
    const g = store.game, r = g.guesses.length;
    $("submit").classList.toggle("ready", g.status === "playing" && current.length === store.len);
    if (r >= maxGuesses() || g.status !== "playing") return;
    rows[r].tiles.forEach((t, i) => {
      const ghost = !current[i] && g.hint === i;
      t.textContent = current[i] || (ghost ? g.answer[i] : "");
      t.className = "tile" + (current[i] ? " filled" : ghost ? " ghost" : "");
      t.style.animationDelay = "";
    });
  }

  function buildKeyboard() {
    const kb = $("keyboard");
    const layout = ["qwertyuiop", "asdfghjkl", "<zxcvbnm>"];
    layout.forEach((line) => {
      const row = document.createElement("div");
      row.className = "krow";
      const spacer = () => { const s = document.createElement("div"); s.className = "spacer"; return s; };
      if (line === "asdfghjkl") row.appendChild(spacer());
      for (const ch of line) {
        const b = document.createElement("button");
        b.className = "key";
        if (ch === "<") { b.textContent = "enter"; b.dataset.k = "Enter"; b.className += " wide"; }
        else if (ch === ">") { b.textContent = "⌫"; b.dataset.k = "Backspace"; b.className += " wide"; b.setAttribute("aria-label", "backspace"); }
        else { b.textContent = ch; b.dataset.k = ch; keyEls[ch] = b; }
        b.onclick = () => { b.blur(); press(b.dataset.k); };
        row.appendChild(b);
      }
      if (line === "asdfghjkl") row.appendChild(spacer());
      kb.appendChild(row);
    });
  }

  function paintKeys() {
    const rank = { x: 1, y: 2, g: 3 };
    const best = {};
    const g = store.game;
    g.guesses.forEach((w) => score(w, g.answer).forEach((s, i) => {
      if (!best[w[i]] || rank[s] > rank[best[w[i]]]) best[w[i]] = s;
    }));
    for (const k in keyEls) keyEls[k].className = "key" + (best[k] ? " " + best[k] : "");
  }

  let msgTimer;
  function flash(text) {
    $("msg").textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { if (store.game.status === "playing") $("msg").textContent = hintText(); }, 1800);
  }

  function press(k) {
    const g = store.game;
    if (busy) return;
    if (g.status !== "playing") { if (k === "Enter") { newGame(store.len); build(); } return; }
    if (k === "Backspace") { current = current.slice(0, -1); paintCurrent(); }
    else if (k === "Enter") submit();
    else if (/^[a-z]$/.test(k) && current.length < store.len) {
      current += k;
      paintCurrent();
      rows[g.guesses.length].tiles[current.length - 1].classList.add("pop");
    }
  }

  function submit() {
    const g = store.game;
    if (current.length < store.len) return shake("too short");
    if (!isValid(store.len, current)) return shake("not in word list");
    if (MODES[store.mode].hard) { const err = hardError(current); if (err) return shake(err); }
    const word = current, r = g.guesses.length;
    g.guesses.push(word);
    current = "";
    paintRow(r, word, score(word, g.answer), true);
    const reveal = store.len * 250 + 450;
    busy = true;
    if (word === g.answer) { g.status = "won"; record(true); }
    else if (g.guesses.length >= g.max) { g.status = "lost"; record(false); }
    save();
    renderStats();
    $("hint").hidden = true;
    setTimeout(() => {
      busy = false;
      paintKeys();
      if (g.status === "won") rows[r].tiles.forEach((t, i) => { t.className = t.className.replace(" flip", "") + " win"; t.style.animationDelay = i * 0.08 + "s"; });
      if (g.status !== "playing") $("msg").textContent = idleMsg();
      else paintCurrent();
      syncButtons();
    }, reveal);
  }

  function shake(text) {
    flash(text);
    const el = rows[store.game.guesses.length].row;
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  }

  // ---------- start ----------
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !$("modal").hidden) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "Enter" && document.activeElement && document.activeElement.tagName === "BUTTON") document.activeElement.blur();
    if (k === "Enter" || k === "Backspace" || /^[a-z]$/.test(k)) { e.preventDefault(); press(k); }
  });
  $("next").onclick = () => { newGame(store.len); build(); };
  $("submit").onclick = () => { $("submit").blur(); press("Enter"); };
  $("gear").onclick = openSettings;
  $("refresh").onclick = () => { $("refresh").blur(); requestNewWord(); };
  $("trophy").onclick = openStats;
  $("modal").onclick = (e) => { if (e.target === $("modal")) closeModal(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
  $("hint").onclick = () => { $("hint").blur(); giveHint(); };
  // iPad/iPhone don't always report rotation through "resize" in time, so also watch the board area itself.
  window.addEventListener("resize", sizeTiles);
  window.addEventListener("orientationchange", () => { [100, 400, 900].forEach((ms) => setTimeout(sizeTiles, ms)); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", sizeTiles);
  if (window.ResizeObserver) new ResizeObserver(sizeTiles).observe($("boardwrap"));

  if (!MODES[store.mode]) store.mode = "normal";
  const okLen = WORDS.answers[store.len] !== undefined;
  const g0 = store.game;
  if (!okLen || !g0 || !g0.answer || g0.answer.length !== store.len) newGame(okLen ? store.len : 5);
  else { if (!g0.max) g0.max = MODES[store.mode].max; if (g0.hint === undefined) g0.hint = null; }
  buildKeyboard();
  build();
})();
