/* V.P.T.J. game: scenes, input, sound and the panels around the board. */
(function () {
  'use strict';
  const V = window.VPTJ, A = window.ART;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), c = cv.getContext('2d'), over = $('over'), stage = $('stage');
  const esc = s => String(s).replace(/[&<>"']/g, m => `&#${m.charCodeAt(0)};`);
  const cash = n => '$' + Math.round(n).toLocaleString('en-US');
  const NAMES = { food: 'food', energy: 'energy', ore: 'ore', crystal: 'crystal' };
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('vptj-' + k)); } catch (e) { return null; } },
    set(k, v) { try { v === null ? localStorage.removeItem('vptj-' + k) : localStorage.setItem('vptj-' + k, JSON.stringify(v)); } catch (e) { /* storage may be off */ } }
  };

  let G = null, scene = null, clock = 0, fast = false, active = -1;

  /* ---------- sound ---------- */
  let ac = null, sound = true;
  function tone(f, at, len, type, vol) {
    if (!ac || !sound) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type || 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(vol || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  }
  const wake = () => {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch (e) { ac = null; }
  };
  const run4 = (a, d, type) => a.forEach((f, i) => tone(f, i * d, d * 1.7, type));
  const sfx = {
    buy: () => run4([392, 523], 0.07), no: () => run4([165, 131], 0.1, 'sawtooth'),
    install: () => run4([330, 440, 554, 659], 0.06), win: () => run4([523, 659, 784, 1047, 784, 1047], 0.08),
    lost: () => run4([392, 330, 262, 196], 0.13, 'triangle'), end: () => run4([294, 220], 0.15),
    claim: () => run4([440, 660], 0.06), tick: () => tone(880, 0, 0.04, 'square', 0.015),
    trade: () => tone(620 + Math.random() * 60, 0, 0.09), pop: () => tone(480, 0, 0.05, 'triangle', 0.06)
  };
  function tune() { // a short march of our own
    const m = [196, 0, 294, 262, 233, 0, 196, 0, 175, 0, 262, 233, 220, 0, 175, 0, 196, 233, 294, 392, 349, 294, 262, 294, 392, 0, 0, 0];
    m.forEach((f, i) => { if (f) tone(f * 2, i * 0.15, 0.17, 'square', 0.03); if (i % 2 === 0) tone(i % 16 < 8 ? 98 : 87.3, i * 0.15, 0.2, 'triangle', 0.09); });
  }

  /* ---------- canvas and loop ---------- */
  let ratio = 1, k = 1; // k makes words larger on small screens
  function size() {
    const w = cv.clientWidth || 900, d = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * d); cv.height = Math.round(w * d * 5 / 9);
    ratio = cv.width / 900; k = V.clamp(640 / w, 1, 1.55);
  }
  const ro = new ResizeObserver(size); ro.observe(cv); size();
  let before = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - before) / 1000); before = now;
    if (scene && !$('rules').open) { clock += dt; if (scene.update) scene.update(dt); }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (scene) scene.draw();
    requestAnimationFrame(frame);
  }
  // Show a scene until its update calls done(value).
  const show = make => new Promise(done => { scene = make(done); });

  /* ---------- panels ---------- */
  const say = t => { $('msg').textContent = t || ''; };
  const phase = t => { $('phase').textContent = G ? `Round ${Math.min(G.round, G.rounds)} of ${G.rounds}: ${t}` : ''; };
  function panel(html, title) {
    over.innerHTML = html; over.scrollTop = 0;
    over.style.background = title ? 'none' : ''; over.style.placeItems = title ? 'end center' : '';
    stage.classList.toggle('open', !!html && !title); stage.classList.toggle('title', !!title);
  }
  function ask(html) {
    panel(`<div class="card">${html}</div>`);
    return new Promise(done => {
      const b = over.querySelector('.go');
      b.focus({ preventScroll: true });
      b.onclick = () => { panel(''); b.blur(); keys.clear(); done(); };
    });
  }
  function people() {
    if (!G) { $('people').innerHTML = $('store').innerHTML = ''; return; }
    $('people').innerHTML = G.players.map(p => `<div class="who${p.i === active ? ' on' : ''}" style="--c:${A.PC[p.i]}"><b>${esc(p.name)}</b><strong>${cash(p.money)}</strong>
      <div class="goods">${V.RES.map(r => `<span>${A.svg(r)}${p[r]}</span>`).join('')}</div></div>`).join('');
    $('store').innerHTML = `<span>Store:</span>${['food', 'energy', 'ore'].map(r => `<span>${A.svg(r)}${G.store[r]} at $${G.price[r]}</span>`).join('')}<span>Robots: ${G.store.vptj} at $${G.price.vptj}</span>`;
  }

  /* ---------- input ---------- */
  const KEYS = [['KeyW', 'KeyS', 'W', 'S'], ['ArrowUp', 'ArrowDown', '↑', '↓'], ['KeyI', 'KeyK', 'I', 'K'], ['KeyT', 'KeyG', 'T', 'G']];
  const keys = new Set(), pad = {}, claims = new Set();
  const humans = () => G.players.filter(p => p.human).map(p => p.i);
  let act = false;
  const playing = () => scene && !over.innerHTML && !$('rules').open;
  addEventListener('keydown', e => {
    if (!playing() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('button') && (e.code === 'Space' || e.code === 'Enter')) return;
    keys.add(e.code);
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'Enter') act = true;
    const h = humans();
    h.forEach((p, n) => { if (KEYS[n].includes(e.code)) claims.add(p); });
    if (h.length === 1 && /^(Arrow|Space|Enter|Key[WS])/.test(e.code)) claims.add(h[0]);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); for (const p in pad) pad[p] = 0; });
  function moveOf(p) {
    const h = humans(), n = h.indexOf(p), solo = h.length === 1;
    const up = keys.has(KEYS[n][0]) || (solo && keys.has('ArrowUp')) || pad[p] === 1;
    const down = keys.has(KEYS[n][1]) || (solo && keys.has('ArrowDown')) || pad[p] === -1;
    return (up ? 1 : 0) - (down ? 1 : 0);
  }
  function pads(kind, who) {
    for (const p in pad) delete pad[p];
    const h = kind ? humans() : [];
    $('pads').innerHTML = h.filter(p => !who || who.includes(p)).map(p => {
      const key = KEYS[h.indexOf(p)], solo = h.length === 1;
      const hint = kind === 'claim' ? (solo ? 'space' : key[2]) : solo ? '↑ ↓' : `${key[2]} ${key[3]}`;
      return `<div class="pad" style="--c:${A.PC[p]}"><small>${esc(G.players[p].name)} (${hint})</small>${kind === 'claim'
        ? `<button data-p="${p}" data-m="claim" style="grid-column:1/-1">Claim</button>`
        : `<button data-p="${p}" data-m="1" aria-label="Up">▲</button><button data-p="${p}" data-m="-1" aria-label="Down">▼</button>`}</div>`;
    }).join('');
  }
  $('pads').addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.preventDefault();
    if (b.dataset.m === 'claim') claims.add(+b.dataset.p);
    else { pad[b.dataset.p] = +b.dataset.m; b.setPointerCapture(e.pointerId); }
  });
  for (const t of ['pointerup', 'pointercancel']) $('pads').addEventListener(t, e => { const b = e.target.closest('button'); if (b) pad[b.dataset.p] = 0; });
  $('pads').addEventListener('contextmenu', e => e.preventDefault());
  const spot = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 900, y: (e.clientY - r.top) / r.height * 500 }; };
  cv.addEventListener('pointerdown', e => { if (playing() && scene.tap) scene.tap(spot(e)); });
  cv.addEventListener('pointermove', e => { if (e.buttons && playing() && scene.drag) scene.drag(spot(e)); });
  $('act').onclick = () => { act = true; $('act').blur(); };

  $('fast').onclick = e => { fast = !fast; e.currentTarget.setAttribute('aria-pressed', fast); };
  $('mute').onclick = e => { sound = !sound; wake(); e.currentTarget.setAttribute('aria-pressed', sound); };
  $('help').onclick = () => $('rules').showModal();
  $('shut').onclick = () => $('rules').close();
  // a finished round is saved, so quitting loses only the current one
  $('quit').onclick = () => { $('rules').close(); keys.clear(); title(); };
  addEventListener('pointerdown', wake); addEventListener('keydown', wake);

  /* ---------- shared drawing ---------- */
  function banner(t, y) {
    c.font = `400 ${28 * k}px ${A.TITLE}, sans-serif`;
    const lines = []; let line = '';
    for (const w of t.split(' ')) { if (line && c.measureText(line + ' ' + w).width > 640) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w; }
    lines.push(line);
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + 56, lh = 34 * k, h = lines.length * lh + 26, top = (y || 250) - h / 2;
    A.box(c, 450 - w / 2, top, w, h, 16, A.INK);
    lines.forEach((l, i) => A.text(c, l, 450, top + 14 + lh * (i + 0.5), 28 * k, '#ffe04a', 'center', A.TITLE));
  }
  function timer(t, max) {
    A.box(c, 12, 478, 876, 14, 7, A.INK);
    if (t > 0) A.box(c, 15, 481, 870 * V.clamp(t / max, 0, 1), 8, 4, t < 6 ? '#ff5a4a' : '#ffe04a');
  }
  const wait = (t, text, draw) => show(done => ({
    update: dt => { t -= dt * (fast ? 2 : 1); if (t <= 0) done(); }, tap: () => { t = 0; },
    draw() { (draw || (() => A.map(c, G, { t: clock, cursor: -1 })))(); if (text) banner(text); }
  }));

  /* ---------- title and setup ---------- */
  function poster() {
    const g = c.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, '#6b2d74'); g.addColorStop(1, '#ff8d6b');
    c.fillStyle = g; c.fillRect(0, 0, 900, 500);
    A.circle(c, 700, 118, 74, '#ffe9b8'); A.circle(c, 722, 104, 66, '#ffd18f'); A.circle(c, 560, 60, 17, '#ffc9a0');
    const range = (y, col, pts) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 500); c.lineTo(0, y); pts.forEach(([x, py]) => c.quadraticCurveTo(x - 38, py + 16, x, py)); c.lineTo(900, 500); c.fill(); };
    range(260, '#d9657a', [[90, 225], [180, 262], [290, 205], [400, 268], [520, 222], [650, 262], [780, 208], [900, 250]]);
    range(300, '#8a3f74', [[120, 255], [230, 306], [350, 262], [480, 312], [610, 270], [760, 312], [900, 256]]);
    c.fillStyle = '#f4b186'; c.beginPath(); c.moveTo(0, 325); c.quadraticCurveTo(450, 285, 900, 330); c.lineTo(900, 500); c.lineTo(0, 500); c.fill();
    c.fillStyle = '#27b9b2'; c.beginPath(); c.moveTo(560, 308); c.quadraticCurveTo(520, 350, 690, 385); c.quadraticCurveTo(830, 425, 760, 500); c.lineTo(900, 500); c.lineTo(900, 440); c.quadraticCurveTo(880, 380, 720, 350); c.quadraticCurveTo(590, 330, 584, 309); c.fill();
    c.fillStyle = '#e2946d'; c.beginPath(); c.moveTo(0, 440); c.quadraticCurveTo(300, 395, 640, 500); c.lineTo(0, 500); c.fill();
    A.text(c, 'V.P.T.J.', 54, 104, 124, A.INK, 'left', A.TITLE); A.text(c, 'V.P.T.J.', 48, 97, 124, '#ffe04a', 'left', A.TITLE);
    A.text(c, 'Claim land. Lead robots. Outbid your friends.', 54, 182, 25 * Math.min(k, 1.3), '#fff3e2', 'left');
    A.person(c, 'stilt', A.PC[2], 95, 328, 2, clock, false, 1);
    A.person(c, 'moss', A.PC[1], 200, 344, 2, clock, false, 1);
    A.person(c, 'fox', A.PC[0], 316, 340, 2.1, clock, true, 1);
    A.bot(c, 450, 346, 2.9, 'food', clock, true);
    A.person(c, 'volt', A.PC[3], 655, 316, 1.6, clock, false, -1);
  }
  function title() {
    G = null; active = -1; people(); pads(); say(''); phase(''); $('act').hidden = true;
    scene = { draw: poster };
    const old = store.get('save');
    panel(`<div class="row" style="justify-content:center">${old && old.v === 1 ? `<button class="go" id="cont">Continue round ${+old.round}</button><button id="new">New game</button>` : '<button class="go" id="new">New game</button>'}</div>`, true);
    $('new').onclick = setup;
    if ($('cont')) $('cont').onclick = () => { G = old; panel(''); play(); };
  }
  function setup() {
    const saved = store.get('setup');
    const s = saved && saved.players && saved.players.length === 4 ? saved : { rounds: 6, players: [
      { name: 'Captain', species: 'blob', human: true }, { name: 'Rusk', species: 'fox', human: false },
      { name: 'Pim', species: 'stilt', human: false }, { name: 'Oona', species: 'volt', human: false }] };
    const draw = () => {
      panel(`<div class="card"><h2>Who is settling?</h2>${s.players.map((p, i) => `<div class="slot" style="--c:${A.PC[i]}">
        <canvas id="face${i}" width="104" height="104"></canvas><input id="name${i}" maxlength="10" value="${esc(p.name)}" aria-label="Name of player ${i + 1}">
        <select id="kind${i}" aria-label="Species of player ${i + 1}">${Object.entries(V.SPECIES).map(([id, x]) => `<option value="${id}"${id === p.species ? ' selected' : ''}>${x.name}</option>`).join('')}</select>
        <button id="who${i}" aria-pressed="${p.human}">${p.human ? 'Human' : 'Computer'}</button><small>${esc(V.SPECIES[p.species].perk)}</small></div>`).join('')}
        <div class="row seg"><span>Length</span>${[6, 12].map(n => `<button data-n="${n}" aria-pressed="${s.rounds === n}">${n} rounds</button>`).join('')}<button class="go" style="margin-left:auto">Land on the planet</button></div></div>`);
      s.players.forEach((p, i) => {
        const f = $('face' + i).getContext('2d'); f.scale(2, 2); A.person(f, p.species, A.PC[i], 26, 30, 0.95, 0, false, 1);
        $('name' + i).oninput = e => { p.name = e.target.value; };
        $('kind' + i).onchange = e => { p.species = e.target.value; draw(); $('kind' + i).focus(); };
        $('who' + i).onclick = () => { p.human = !p.human; draw(); $('who' + i).focus(); };
      });
      over.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { s.rounds = +b.dataset.n; draw(); }; });
      over.querySelector('.go').onclick = () => {
        s.players.forEach((p, i) => { p.name = p.name.trim() || 'Player ' + (i + 1); });
        store.set('setup', s); G = V.newGame(s.players, s.rounds); panel(''); tune(); play();
      };
    };
    draw();
  }

  /* ---------- a whole game ---------- */
  async function play() {
    const g = G;
    while (G.round <= G.rounds) {
      store.set('save', G); active = -1; people();
      await grant();
      if (G.round > 1 && V.freePlots(G).length && V.rnd() < 0.45) await landSale();
      for (const p of V.ranking(G).reverse()) await turn(p);
      active = -1; people();
      await harvest();
      for (const r of V.RES) await market(r);
      V.endRound(G); people();
      if (G !== g) return;
      if (G.round <= G.rounds) await summary();
    }
    await finale();
  }

  async function grant() {
    phase('claim land');
    if (!V.freePlots(G).length) return;
    const h = humans(), solo = h.length === 1;
    if (G.round === 1 && h.length) {
      await ask(`<h2>Claim your first plot</h2><p>A yellow marker sweeps over the free land. ${solo ? 'Press <kbd>Space</kbd>, or tap the board,' : 'Press your <b>▲</b> key or Claim button'} when it is on the plot you want. First come, first served.</p>
        <p>River grows the most food, plains collect the most energy and mountains hold ore. Crystal hides underground.</p><button class="go">Start the sweep</button>`);
    }
    const open = new Set(G.players.map(p => p.i));
    pads('claim'); claims.clear();
    say(h.length ? (solo ? 'Press space, or tap the board, to claim the marked plot.' : 'Press your ▲ key to claim the marked plot.') : 'The settlers claim land.');
    await show(done => {
      let i = -1, t = 0, laps = 0, react = {}, end = -1;
      const next = () => {
        const free = V.freePlots(G);
        if (!free.length || !open.size) { end = 0.9; return; }
        let n = free.find(j => j > i);
        if (n === undefined) {
          if (++laps >= 2) {
            for (const p of [...open]) { const f = V.favourite(G, p); if (f !== undefined) { G.plots[f].owner = p; open.delete(p); } }
            say('Time is up. The land office picked the remaining plots.'); end = 1.6; return;
          }
          n = free[0];
        }
        i = n; t = 0.5; react = {}; sfx.tick();
        for (const p of open) if (!G.players[p].human && V.favourite(G, p) === i) react[p] = 0.12 + V.rnd() * 0.3;
      };
      const take = p => { G.plots[i].owner = p; open.delete(p); claims.clear(); sfx.claim(); say(`${G.players[p].name} claims a plot.`); t = 0.35; react = {}; };
      next();
      return {
        update(dt) {
          if (end >= 0) { end -= dt; if (end < 0) { pads(); done(); } return; }
          const sp = h.some(p => open.has(p)) ? 1 : fast ? 6 : 3;
          t -= dt * sp;
          if (G.plots[i].owner < 0) {
            const mine = [...claims].filter(p => open.has(p)); claims.clear();
            if (mine.length) take(mine[Math.floor(V.rnd() * mine.length)]);
            else for (const p in react) { react[p] -= dt * sp; if (react[p] <= 0) { take(+p); break; } }
          }
          if (t <= 0) next();
        },
        tap() { if (solo) claims.add(h[0]); },
        draw() { A.map(c, G, { t: clock, cursor: end >= 0 ? -1 : i }); }
      };
    });
  }

  async function landSale() {
    phase('land auction');
    const plot = V.favourite(G, V.ri(0, 3)); let a;
    say('Everyone may bid. The highest bidder when time runs out gets the plot.');
    await wait(2.6, 'This plot is up for auction', () => A.map(c, G, { t: clock, cursor: plot }));
    a = new V.Auction(G, 'land', [1, 1, 1, 1]);
    await auction(a, 'Land', plot);
    if (a.winner >= 0) { G.plots[plot].owner = a.winner; sfx.win(); }
    people();
    await wait(2, a.winner >= 0 ? `${G.players[a.winner].name} buys the plot for $${a.price}` : 'Nobody wanted it');
  }

  async function turn(p) {
    const P = G.players[p]; active = p;
    phase(`${P.name}'s turn`);
    const ev = V.personalEvent(G, p), dev = new V.Dev(G, p);
    people();
    if (P.human) {
      const bare = V.plotsOf(G, p).filter(q => !q.res).length;
      await ask(`<h2>${esc(P.name)}, your turn</h2>${ev ? `<p><b>${ev.good ? 'Good news' : 'Bad luck'}:</b> ${esc(ev.text)}</p>` : ''}
        <p>${dev.hungry ? `You are ${dev.hungry} food short, so this turn is only ${dev.max} seconds.` : `You ate well. You have ${dev.max} seconds.`}
        ${bare ? `${bare} of your plots ${bare === 1 ? 'has' : 'have'} no robot.` : 'All your plots have robots.'}</p>
        ${G.round === 1 ? '<p>Stable first, then a shop, then out of town to your plot. Press <kbd>Space</kbd> or the Install button there. Finish at the pub.</p>' : ''}<button class="go">Start</button>`);
      say(bare ? 'Buy a V.P.T.J. at the stable.' : 'Visit the pub, go prospecting, or swap a robot.');
    } else say(ev ? `${P.name}: ${ev.text}` : `${P.name} is working.`);
    act = false;
    await show(done => {
      let goal = null, end = -1, warned = 9;
      return {
        update(dt) {
          if (end >= 0) { end -= dt * (P.human ? 1 : 2); if (end < 0) { $('act').hidden = true; done(); } return; }
          if (P.human) {
            const on = (...a) => a.some(x => keys.has(x)) ? 1 : 0;
            let inp = { dx: on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), dy: on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW') };
            if (inp.dx || inp.dy) goal = null;
            else if (goal) { inp = dev.steer(goal); if (inp.there) { goal = null; inp = { dx: 0, dy: 0 }; } }
            inp.act = act; act = false;
            dev.step(dt, inp);
            const what = dev.canAct(); $('act').hidden = !what || dev.done; if (what && $('act').textContent !== what) $('act').textContent = what;
            if (dev.time < warned) { warned = Math.ceil(dev.time) - 1; sfx.tick(); }
          } else for (let n = fast ? 10 : 3; n-- && !dev.done;) dev.step(Math.min(dt, 0.034), dev.aiInput());
          for (const e of dev.events.splice(0)) {
            if (e.k === 'door' || e.k === 'scene') { goal = null; continue; }
            if (P.human || e.k === 'win' || e.k === 'lost') say(e.text);
            if (sfx[e.k] && (P.human || e.k !== 'no')) sfx[e.k]();
            people();
          }
          if (dev.done) end = 1.6;
        },
        tap(m) {
          if (!P.human) return;
          if (dev.scene === 'town') {
            if (m.y < V.STREET.top || m.y > V.STREET.bottom) {
              const d = V.DOORS.filter(d => d.up === (m.y < 250)).sort((a, b) => Math.abs(a.x - m.x) - Math.abs(b.x - m.x))[0];
              goal = { door: d.k };
            } else goal = { scene: 'town', x: m.x < 90 ? -40 : m.x > 810 ? 940 : m.x, y: m.y };
          } else goal = V.plotAt(m.x, m.y) === V.TOWN ? { scene: 'town', x: 0, y: 0 } : { scene: 'map', x: V.clamp(m.x, 16, 884), y: V.clamp(m.y, 22, 484) };
        },
        drag(m) { if (dev.scene === 'map' && goal && goal.scene === 'map') this.tap(m); },
        draw() {
          const inTown = dev.scene === 'town', s = inTown ? 1.35 : 0.85;
          inTown ? A.street(c, G, dev, k) : A.map(c, G, { t: clock, cursor: -1 });
          if (inTown) for (const [x, r] of [[24, 1], [876, -1]]) A.poly(c, [[x - 12 * r, 250], [x + 8 * r, 234], [x + 8 * r, 266]], A.INK);
          if (goal && goal.scene === 'map' && !inTown) { c.strokeStyle = A.INK; c.lineWidth = 3; c.beginPath(); c.arc(goal.x, goal.y, 9, 0, 7); c.stroke(); }
          if (dev.critter && !inTown) A.glimmer(c, dev.critter.x, dev.critter.y, clock);
          const moving = dev.walk !== this.w; this.w = dev.walk;
          if (dev.carry) A.bot(c, dev.bx, dev.by + 4, s * 0.95, dev.carry.res, clock, moving);
          if (!dev.done || !dev.won) A.person(c, P.species, A.PC[p], dev.x, dev.y, s, clock, moving, dev.face);
          if (dev.kit) { A.box(c, dev.x + 14 * s, dev.y, 15 * s, 13 * s, 3, A.INK); A.box(c, dev.x + 16 * s, dev.y + 2, 11 * s, 9 * s, 2, '#58e0ff'); }
          timer(dev.time, dev.max);
          if (dev.done) banner(dev.won ? `+$${dev.won}` : 'Time is up');
        }
      };
    });
  }

  async function harvest() {
    phase('harvest'); say('The robots get to work.');
    const ev = V.colonyEvent(G);
    if (ev) { say(ev.text); ev.k === 'storm' || ev.k === 'flare' || ev.k === 'meteor' ? sfx.win() : sfx.lost(); await wait(3.2, ev.text, () => A.map(c, G, { t: clock, cursor: ev.plot })); }
    const out = V.produce(G, ev);
    const top = Math.max(0, ...out.map(o => o.n));
    await show(done => {
      let t = 0, n = 0; const sp = () => fast ? 3 : 1;
      return {
        update(dt) { t += dt * sp(); const m = Math.min(top, Math.floor(t / 0.28)); if (m > n) { n = m; sfx.pop(); } if (t > top * 0.28 + 2.2) done(); },
        tap() { t += 9; },
        draw() {
          A.map(c, G, { t: clock, cursor: -1 });
          for (const o of out) {
            const x = o.i % 9 * 100, y = Math.floor(o.i / 9) * 100;
            if (o.dark) { A.box(c, x + 8, y + 63, 84, 28, 6, A.INK); A.text(c, 'No power', x + 50, y + 77, 18, '#ff8d6b'); continue; }
            const m = Math.min(o.n, n); if (!m) continue;
            const w = Math.min(4, m) * 20 + 8, r = Math.ceil(m / 4);
            A.box(c, x + 50 - w / 2, y + 92 - r * 20 - 4, w, r * 20 + 4, 6, A.INK + 'dd');
            for (let j = 0; j < m; j++) A.icon(c, o.res, x + 50 - w / 2 + 14 + j % 4 * 20, y + 81 - Math.floor(j / 4) * 20, 16);
          }
        }
      };
    });
    people();
  }

  /* ---------- auctions ---------- */
  async function market(res) {
    const total = G.players.reduce((s, p) => s + p[res], 0);
    const roles = G.players.map(p => V.defaultRole(G, p.i, res));
    if (!total && (res === 'crystal' || res === 'ore' || !G.store[res])) return;
    phase(`${NAMES[res]} auction`);
    const h = humans();
    say(res === 'crystal' ? `The store pays $${G.price.crystal} for crystal today and never sells any.` : `The store pays $${G.price[res]} for ${NAMES[res]}.`);
    if (h.length) {
      scene = { draw: () => floor(null) };
      const face = (i, r, t) => `<button data-i="${i}" data-r="${r}" aria-pressed="${roles[i] === r}"${r < 0 && !G.players[i][res] ? ' hidden' : ''}>${t}</button>`;
      const wants = ['Out', 'Buys', 'Sells'];
      const p = ask(`<h2>${cap(NAMES[res])} auction</h2><table><thead><tr><th>Settler</th><th>Has</th>${res === 'food' || res === 'energy' ? '<th>Needs</th>' : ''}<th>Plan</th></tr></thead><tbody>${G.players.map(P => `<tr><td><span class="dot" style="--c:${A.PC[P.i]}"></span>${esc(P.name)}</td><td>${P[res]}</td>${res === 'food' || res === 'energy' ? `<td>${V.need(G, P.i, res)}</td>` : ''}
        <td>${P.human ? `<span class="row seg" style="justify-content:flex-end">${face(P.i, 1, 'Buy')}${face(P.i, -1, 'Sell')}${face(P.i, 0, 'Skip')}</span>` : wants[roles[P.i] < 0 ? 2 : roles[P.i]]}</td></tr>`).join('')}</tbody></table>
        <div class="row"><button class="go">Open the auction</button><span>The store pays $${G.price[res]}${res !== 'crystal' ? ` and has ${G.store[res]} left` : ''}.</span></div>`);
      over.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => {
        roles[+b.dataset.i] = +b.dataset.r;
        over.querySelectorAll(`[data-i="${b.dataset.i}"]`).forEach(o => o.setAttribute('aria-pressed', +o.dataset.r === roles[+b.dataset.i]));
      }; });
      await p;
    }
    if (!roles.some(r => r)) return;
    await auction(new V.Auction(G, res, roles), cap(NAMES[res]), -1);
  }

  function floor(a) {
    const g = c.createLinearGradient(0, 0, 0, 500); g.addColorStop(0, '#5d2c60'); g.addColorStop(1, '#8a4579');
    c.fillStyle = g; c.fillRect(0, 0, 900, 500);
    c.fillStyle = '#4b2357'; c.fillRect(0, 0, 900, 78); c.fillRect(0, 412, 900, 88);
  }
  function auction(a, name, plot) {
    const who = humans().filter(p => a.pl[p].role);
    pads('move', who);
    if (who.length) say(a.land ? 'Walk up to bid. Money is only paid if you win.' : 'Buyers walk up, sellers walk down. Stand together to trade.');
    return show(done => {
      let end = -1;
      const Y = v => { const o = a.off(), lo = a.lo - o, hi = a.hi + o; return 435 - (v - lo) / (hi - lo) * 380; };
      const X = i => 262 + i * 140;
      return {
        update(dt) {
          if (end >= 0) { end -= dt; if (end < 0) { pads(); people(); done(); } return; }
          const moves = []; who.forEach(p => { moves[p] = moveOf(p); });
          const busy = who.some(p => a.pl[p].role);
          for (let n = busy ? 1 : fast ? 8 : 3; n-- && !a.done;) a.step(dt, moves);
          let paid = false;
          for (const e of a.events.splice(0)) { if (e.k === 'trade') paid = true; else { say(e.text); sfx.no(); } }
          if (paid) { sfx.trade(); people(); }
          if (a.done) end = 0.7;
        },
        draw() {
          floor(a);
          const line = (y, col, dash) => { c.strokeStyle = col; c.lineWidth = dash ? 4 : 5; c.setLineDash(dash ? [12, 9] : []); c.beginPath(); c.moveTo(190, y); c.lineTo(880, y); c.stroke(); c.setLineDash([]); };
          const top = Y(a.hi), bot = Y(a.lo), fs = 23 * k;
          line(top, '#ffb59b'); line(bot, '#ffb59b');
          A.text(c, a.land ? '' : a.storeSells() ? 'Store sells' : 'Top price', 16, top - fs * 0.55, 19 * k, '#ffd9c8', 'left'); A.text(c, '$' + a.hi, 16, top + fs * 0.5, fs, '#fff', 'left', A.TITLE);
          A.text(c, a.land ? 'Starts at' : 'Store buys', 16, bot - fs * 0.55, 19 * k, '#ffd9c8', 'left'); A.text(c, '$' + a.lo, 16, bot + fs * 0.5, fs, '#fff', 'left', A.TITLE);
          const { b, s } = a.best();
          const tag = (y, v, col, t) => { line(y, col, true); A.box(c, 12, y - fs * 0.62, 172, fs * 1.24, 7, A.INK); A.text(c, `${t} $${Math.round(v)}`, 98, y + 1, 21 * k, col); };
          if (s >= 0 && Y(a.ask(s)) > top + 24 && Y(a.ask(s)) < bot - 24) tag(Y(a.ask(s)), a.ask(s), '#7df0e4', 'Ask');
          if (b >= 0 && Y(a.bid(b)) > top + 24 && Y(a.bid(b)) < bot - 24 && (s < 0 || a.ask(s) - a.bid(b) > 0.6)) tag(Y(a.bid(b)), a.bid(b), '#ffe04a', 'Bid');
          a.pl.forEach((q, i) => {
            const P = G.players[i], x = X(i), out = !q.role, y = out ? 448 : Y(q.pos);
            const m = q.pos !== q.was; q.was = q.pos;
            c.globalAlpha = out ? 0.35 : 1;
            A.person(c, P.species, A.PC[i], x, y - 20, 1.25, clock, m && !out, 1);
            c.globalAlpha = 1;
            if (!a.land) { const n = String(P[a.res]); A.box(c, x + 24, y - 38, 54, 28, 8, A.INK); A.icon(c, a.res, x + 38, y - 24, 18); A.text(c, n, x + 61, y - 23, 21, '#fff'); }
          });
          if (a.last) { const x = a.last.b >= 0 ? X(a.last.b) : X(a.last.s), u = clock * 3 % 1; A.icon(c, a.res, x + (a.last.b >= 0 && a.last.s >= 0 ? (X(a.last.s) - x) * (1 - u) : 0), Y(a.last.price) - 62 - Math.sin(u * 3.1) * 14, 30); }
          timer(a.time, a.max);
          if (end >= 0) banner(`${name} auction closed`);
        }
      };
    });
  }

  /* ---------- results ---------- */
  function table() {
    return `<table><thead><tr><th>Settler</th><th>Money</th><th>Land</th><th>Goods</th><th>Total</th></tr></thead><tbody>${V.ranking(G).map(p => {
      const w = V.worth(G, p);
      return `<tr><td><span class="dot" style="--c:${A.PC[p]}"></span>${esc(G.players[p].name)}</td><td>${cash(w.money)}</td><td>${cash(w.land)}</td><td>${cash(w.goods)}</td><td><b>${cash(w.total)}</b></td></tr>`;
    }).join('')}</tbody></table><p>The whole colony is worth <b>${cash(V.colony(G))}</b>.</p>`;
  }
  const mapScene = () => { scene = { draw: () => A.map(c, G, { t: clock, cursor: -1 }) }; };
  async function summary() {
    mapScene(); $('phase').textContent = `Round ${G.round - 1} of ${G.rounds}: standings`; say('');
    if (!humans().length) return wait(3, `${G.players[V.ranking(G)[0]].name} is in the lead`);
    await ask(`<h2>After round ${G.round - 1}</h2>${table()}<button class="go">Go to round ${G.round}</button>`);
  }
  async function finale() {
    store.set('save', null); scene = { draw: poster }; phase('the end'); sfx.win();
    const [h, t] = V.verdict(G), w = G.players[V.ranking(G)[0]];
    say('');
    await ask(`<h2>${esc(w.name)} wins!</h2><p><b>${h}.</b> ${t}</p>${table()}<button class="go">Back to the title</button>`);
    title();
  }

  title(); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.load) document.fonts.load('40px "Lilita One"').catch(() => {});
})();
