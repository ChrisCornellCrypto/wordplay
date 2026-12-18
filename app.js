(() => {
  "use strict";
  const MAX_GUESSES = 6;
  const KEY = "wordgame.v1";
  const $ = (id) => document.getElementById(id);

  // ---------- storage ----------
  const blank = () => ({ len: 5, game: null, stats: { cur: 0, best: 0, wins: [] } });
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

  function newGame(len) {
    const list = WORDS.answers[len];
    store.len = len;
    store.game = { answer: list[Math.floor(Math.random() * list.length)], guesses: [], status: "playing" };
    save();
  }

  // ---------- stats ----------
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  function weekStart(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
    return x;
  }
  function record(won) {
    const s = store.stats;
    if (won) { s.cur++; s.best = Math.max(s.best, s.cur); s.wins.push(ymd(new Date())); }
    else s.cur = 0;
  }
  function renderStats() {
    const s = store.stats, now = new Date();
    const wk = ymd(weekStart(now)), mo = ymd(now).slice(0, 7);
    const weekWins = s.wins.filter((d) => d >= wk).length;
    const monthWins = s.wins.filter((d) => d.slice(0, 7) === mo).length;
    $("stats").innerHTML =
      `<span>streak ${s.cur}</span><span>best ${s.best}</span><span>week ${weekWins}</span><span>month ${monthWins}</span>`;
  }

  // ---------- UI ----------
  let current = "";
  let busy = false;
  const rows = [];
  const keyEls = {};

  function renderLengths() {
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
    const len = store.len;
    const w = Math.min(window.innerWidth - 16, 500);
    const h = window.innerHeight - 330;
    const ts = Math.max(30, Math.min(62, Math.floor((w - 5 * (len - 1)) / len), Math.floor((h - 5 * 5) / MAX_GUESSES)));
    document.documentElement.style.setProperty("--ts", ts + "px");
  }

  function build() {
    renderLengths();
    sizeTiles();
    const board = $("board");
    board.innerHTML = "";
    rows.length = 0;
    for (let r = 0; r < MAX_GUESSES; r++) {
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
    paintKeys();
    $("msg").textContent = g.status === "won" ? "nice" : g.status === "lost" ? g.answer : "";
    $("next").hidden = g.status === "playing";
    renderStats();
  }

  function paintRow(r, word, res) {
    rows[r].tiles.forEach((t, i) => { t.textContent = word[i]; t.className = "tile " + res[i]; });
  }

  function paintCurrent() {
    const r = store.game.guesses.length;
    if (r >= MAX_GUESSES) return;
    rows[r].tiles.forEach((t, i) => {
      t.textContent = current[i] || "";
      t.className = "tile" + (current[i] ? " filled" : "");
    });
  }

  function buildKeyboard() {
    const kb = $("keyboard");
    const layout = ["qwertyuiop", "asdfghjkl", "<zxcvbnm>"];
    layout.forEach((line) => {
      const row = document.createElement("div");
      row.className = "krow";
      for (const ch of line) {
        const b = document.createElement("button");
        b.className = "key";
        if (ch === "<") { b.textContent = "enter"; b.dataset.k = "Enter"; b.className += " wide"; }
        else if (ch === ">") { b.textContent = "⌫"; b.dataset.k = "Backspace"; b.className += " wide"; b.setAttribute("aria-label", "backspace"); }
        else { b.textContent = ch; b.dataset.k = ch; keyEls[ch] = b; }
        b.onclick = () => { b.blur(); press(b.dataset.k); };
        row.appendChild(b);
      }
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
    msgTimer = setTimeout(() => { if (store.game.status === "playing") $("msg").textContent = ""; }, 1500);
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
    const word = current, r = g.guesses.length;
    g.guesses.push(word);
    current = "";
    paintRow(r, word, score(word, g.answer));
    if (word === g.answer) { g.status = "won"; record(true); }
    else if (g.guesses.length >= MAX_GUESSES) { g.status = "lost"; record(false); }
    save();
    paintKeys();
    renderStats();
    if (g.status === "won") $("msg").textContent = "nice";
    else if (g.status === "lost") $("msg").textContent = g.answer;
    $("next").hidden = g.status === "playing";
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
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "Enter" && document.activeElement && document.activeElement.tagName === "BUTTON") document.activeElement.blur();
    if (k === "Enter" || k === "Backspace" || /^[a-z]$/.test(k)) { e.preventDefault(); press(k); }
  });
  $("next").onclick = () => { newGame(store.len); build(); };
  window.addEventListener("resize", sizeTiles);

  const g = store.game;
  const okLen = WORDS.answers[store.len] !== undefined;
  if (!okLen || !g || !g.answer || g.answer.length !== store.len) newGame(okLen ? store.len : 5);
  buildKeyboard();
  build();
})();
