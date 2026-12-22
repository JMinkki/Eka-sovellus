/* V.P.T.J. art: everything is drawn from shapes, light from the upper left. */
(function () {
  'use strict';
  const V = window.VPTJ, TAU = Math.PI * 2;
  const PC = ['#e8304a', '#2f62ff', '#1f9d4d', '#ffffff'];       // player colours
  const RC = { food: '#5fc24a', energy: '#ffd21f', ore: '#9a8fa8', crystal: '#58e0ff' };
  const INK = '#34173f';
  const PATH = { // 24 x 24 icons, shared by canvas and page
    food: 'M12 22C5 19 3 12 6 5c5 0 8 2 9 6 1-3 3-4 6-4 1 7-2 13-9 15z',
    energy: 'M14 1 4 14h6l-2 9L20 9h-7z',
    ore: 'M3 17 6 8l7-4 7 5 1 8-6 4H7z',
    crystal: 'M12 1l7 8-7 14L5 9z'
  };
  const P2 = {}; for (const k in PATH) P2[k] = new Path2D(PATH[k]);
  const svg = r => `<svg class="i" viewBox="0 0 24 24" role="img" aria-label="${r}"><path d="${PATH[r]}" fill="${RC[r]}"/></svg>`;

  function icon(c, r, x, y, s) {
    c.save(); c.translate(x - s / 2, y - s / 2); c.scale(s / 24, s / 24);
    c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(P2[r]);
    c.fillStyle = RC[r]; c.fill(P2[r]); c.restore();
  }
  const circle = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const oval = (c, x, y, a, b, f, rot) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, rot || 0, 0, TAU); c.fill(); };
  const box = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const poly = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
  function text(c, s, x, y, size, fill, align, font) {
    c.font = `${font ? 400 : 800} ${size}px ${font || 'Nunito'}, system-ui, sans-serif`;
    c.textAlign = align || 'center'; c.textBaseline = 'middle';
    c.fillStyle = fill; c.fillText(s, x, y);
  }
  const TITLE = '"Lilita One"';

  /* The V.P.T.J.: a round robot on three stubby legs with one big lens */
  function bot(c, x, y, s, res, t, moving) {
    c.save(); c.translate(x, y); c.scale(s, s);
    oval(c, 2, 17, 17, 5, '#34173f55');
    for (const i of [-1, 0, 1]) {
      const l = moving ? Math.max(0, Math.sin(t * 14 + i * 2)) * 4 : 0;
      box(c, i * 10 - 3, 6 - l, 6, 11, 3, INK);
    }
    circle(c, 0, -2, 15.5, INK);
    circle(c, 0, -2, 13, '#d9d2e6');
    c.save(); c.beginPath(); c.arc(0, -2, 13, 0, TAU); c.clip();
    oval(c, 5, 6, 15, 11, '#a89bbd');
    c.fillStyle = res ? RC[res] : '#ff8d6b'; c.fillRect(-14, 3, 28, 5);
    c.restore();
    circle(c, 3, -5, 6, INK); circle(c, 4, -5, 4, '#58e0ff'); circle(c, 2.6, -6.6, 1.5, '#fff');
    c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-4, -15); c.quadraticCurveTo(-6, -22, -9, -23); c.stroke();
    circle(c, -9, -23, 3, res ? RC[res] : '#ff8d6b');
    c.restore();
    if (res) icon(c, res, x + 13 * s, y - 22 * s, 15 * s);
  }

  /* Settlers. Each is about 40 units tall, feet at y+20. */
  const SKIN = { blob: ['#ff9ccf', '#dd6aa9'], fox: ['#ff9340', '#d86a1c'], stilt: ['#8fe3d0', '#53b8a4'], moss: ['#93b85a', '#698c37'], volt: ['#c9d2e4', '#8f9bb8'], settler: ['#f0b88c', '#cb8b5e'] };
  function person(c, sp, color, x, y, s, t, moving, face) {
    const [a, b] = SKIN[sp], step = moving ? Math.sin(t * 13) * 4 : 0, hop = moving ? -Math.abs(Math.sin(t * 13)) * 2 : 0;
    c.save(); c.translate(x, y); c.scale(s * (face < 0 ? -1 : 1), s);
    oval(c, 1, 20, 14, 4, '#34173f55');
    const eye = (ex, ey, r) => { circle(c, ex, ey, r, '#fff'); circle(c, ex + r * 0.35, ey, r * 0.55, INK); };
    const leg = (lx, top, w) => { box(c, lx - w / 2 - 1, top, w + 2, 20 - top + (lx < 0 ? step : -step) * 0.4, 3, INK); };
    if (sp === 'blob') {
      c.translate(0, hop);
      oval(c, 0, 6, 17, 15, INK); oval(c, 0, 5.5, 15, 13, a); oval(c, 3, 13, 10, 5, b);
      box(c, -14, 9, 28, 5, 2, color);
      eye(-2, -1, 4.5); eye(8, -1, 4.5);
    } else if (sp === 'moss') {
      leg(-8, 10, 5); leg(8, 10, 5); c.translate(0, hop);
      box(c, -17, -18, 34, 33, 13, INK); box(c, -15, -16, 30, 29, 11, a); box(c, -15, 3, 30, 10, 5, color);
      oval(c, -5, -18, 7, 4, b); oval(c, 6, -18, 5, 3, b);
      eye(1, -6, 3.6); eye(10, -6, 3.6);
    } else if (sp === 'volt') {
      leg(-5, 10, 4); leg(5, 10, 4); c.translate(0, hop);
      box(c, -11, -4, 22, 18, 4, INK); box(c, -9, -2, 18, 14, 3, color);
      box(c, -14, -24, 28, 20, 6, INK); box(c, -12, -22, 24, 16, 4, a); box(c, -8, -19, 19, 9, 3, INK);
      circle(c, -1, -14.5, 2.4, '#ffe04a'); circle(c, 7, -14.5, 2.4, '#ffe04a');
    } else {
      const tall = sp === 'stilt' ? 9 : 0;
      leg(-4, 8 - tall, 4); leg(5, 8 - tall, 4); c.translate(0, hop - tall);
      if (sp === 'fox') { oval(c, -14, 7, 10, 6, INK, -0.6); oval(c, -14, 7, 8, 4, a, -0.6); oval(c, -18, 4, 4, 3, '#fff', -0.6); }
      box(c, -10, -5, 20, 19, 7, INK); box(c, -8, -3, 16, 15, 5, color);
      if (sp === 'fox') { poly(c, [[-11, -14], [-10, -30], [0, -21]], INK); poly(c, [[1, -21], [10, -30], [12, -14]], INK); poly(c, [[-8, -17], [-8, -25], [-2, -20]], a); poly(c, [[4, -20], [9, -25], [9, -17]], a); }
      circle(c, 0, -13, 11.5, INK); circle(c, 0, -13, 9.5, a);
      if (sp === 'fox') { oval(c, 8, -9, 7, 4, '#fff'); circle(c, 14, -10, 2, INK); eye(0, -15, 2.8); }
      else if (sp === 'stilt') { eye(3, -14, 5.5); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(-3, -23); c.lineTo(-6, -31); c.moveTo(3, -23); c.lineTo(5, -31); c.stroke(); circle(c, -6, -31, 2.5, b); circle(c, 5, -31, 2.5, b); }
      else { box(c, -12, -25, 24, 8, 4, INK); box(c, -10, -24, 20, 5, 2, color); box(c, 4, -20, 13, 4, 2, INK); eye(1, -12, 2.6); eye(7, -12, 2.6); }
    }
    c.restore();
  }

  const noise = n => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
  function plotGround(c, q, i, t) {
    const x = i % 9 * 100, y = Math.floor(i / 9) * 100;
    if (q.t === 'river' || q.t === 'town') return;
    c.fillStyle = (i + Math.floor(i / 9)) % 2 ? '#f7b98f' : '#f4b186'; c.fillRect(x, y, 100.5, 100.5);
    for (let k = 0; k < 4; k++) {
      const a = x + 14 + noise(i * 7 + k) * 72, b = y + 16 + noise(i * 13 + k) * 70;
      if (q.t === 'plain') { c.strokeStyle = '#db8a66'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(a - 5, b - 5); c.quadraticCurveTo(a, b - 1, a, b + 3); c.quadraticCurveTo(a, b - 1, a + 6, b - 6); c.stroke(); }
    }
    if (q.t === 'hill') for (let k = 0; k < q.hills; k++) {
      const w = 56 - q.hills * 4, a = x + 50 + (k - (q.hills - 1) / 2) * 28, b = y + 72 + (k % 2) * 12, h = 50 + noise(i + k * 9) * 12;
      oval(c, a + 7, b, w / 2 + 5, 7, '#c9775d');
      c.fillStyle = '#8a4579'; c.beginPath(); c.moveTo(a - w / 2, b); c.quadraticCurveTo(a - 10, b - 14, a - 5, b - h); c.quadraticCurveTo(a, b - h - 7, a + 6, b - h + 2); c.quadraticCurveTo(a + 10, b - 14, a + w / 2, b); c.closePath(); c.fill();
      c.fillStyle = '#622c60'; c.beginPath(); c.moveTo(a + 1, b - h - 3); c.quadraticCurveTo(a + 9, b - h, a + 10, b - 26); c.quadraticCurveTo(a + 14, b - 10, a + w / 2, b); c.lineTo(a - 4, b); c.quadraticCurveTo(a + 8, b - 22, a + 1, b - h - 3); c.fill();
      c.fillStyle = '#ffd9c2'; c.beginPath(); c.moveTo(a - 7, b - h + 9); c.quadraticCurveTo(a - 5, b - h - 5, a + 1, b - h - 3); c.quadraticCurveTo(a + 7, b - h, a + 8, b - h + 10); c.lineTo(a + 1, b - h + 5); c.closePath(); c.fill();
    }
  }
  function river(c, t) {
    const g = c.createLinearGradient(400, 0, 500, 0); g.addColorStop(0, '#2cc4b6'); g.addColorStop(1, '#1b97a8');
    c.fillStyle = '#e59a74'; c.fillRect(396, 0, 108, 500);
    c.fillStyle = g; c.beginPath(); c.moveTo(402, 0);
    for (let y = 0; y <= 500; y += 20) c.lineTo(403 + Math.sin(y / 38) * 4, y);
    for (let y = 500; y >= 0; y -= 20) c.lineTo(497 + Math.sin(y / 31) * 4, y);
    c.fill();
    c.strokeStyle = '#9af0e2'; c.lineWidth = 3; c.lineCap = 'round';
    for (let k = 0; k < 13; k++) { const y = (k * 41 + t * 16) % 520 - 10, x = 418 + noise(k) * 50; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 7, y + 6, x + 15, y); c.stroke(); }
  }
  function town(c) {
    oval(c, 458, 292, 56, 14, '#176f80');
    box(c, 402, 208, 96, 84, 14, INK); box(c, 406, 212, 88, 74, 11, '#ffdcae');
    box(c, 406, 240, 88, 18, 0, '#cf9a86');
    [[414, 218, '#e8304a'], [438, 214, '#27b9b2'], [464, 218, '#ffe04a'], [414, 262, '#8a4579'], [440, 265, '#ff8d6b'], [466, 262, '#5fc24a']].forEach(([x, y, f]) => {
      box(c, x, y, 21, 20, 3, INK); box(c, x + 2, y + 2, 17, 16, 2, f); box(c, x + 8, y + 10, 6, 8, 1, INK);
    });
  }
  // o: { t, cursor, active, hide }
  function map(c, G, o) {
    river(c, o.t);
    G.plots.forEach((q, i) => plotGround(c, q, i, o.t));
    town(c);
    G.plots.forEach((q, i) => {
      if (i === V.TOWN) return;
      const x = i % 9 * 100, y = Math.floor(i / 9) * 100;
      if (q.owner >= 0) {
        c.strokeStyle = INK; c.lineWidth = 9; c.beginPath(); c.roundRect(x + 5, y + 5, 90, 90, 10); c.stroke();
        c.strokeStyle = PC[q.owner]; c.lineWidth = 5; c.stroke();
        if (!q.res) { c.fillStyle = INK; c.fillRect(x + 17, y + 14, 4, 27); poly(c, [[x + 21, y + 14], [x + 41, y + 21], [x + 21, y + 28]], PC[q.owner]); }
      }
      if (q.seen && q.t !== 'river') for (let k = 0; k < Math.max(1, q.crystal); k++) {
        if (q.crystal) icon(c, 'crystal', x + 21 + k * 15, y + 82, 15); else circle(c, x + 21, y + 82, 4, INK);
      }
      if (q.res && !(o.hide && o.hide.has(i))) bot(c, x + 50, y + 52, 1.15, q.res, o.t, false);
    });
    if (o.cursor >= 0) {
      const x = o.cursor % 9 * 100, y = Math.floor(o.cursor / 9) * 100;
      c.strokeStyle = INK; c.lineWidth = 14; c.strokeRect(x + 6, y + 6, 88, 88); c.strokeStyle = '#ffe04a'; c.lineWidth = 8; c.strokeRect(x + 6, y + 6, 88, 88);
    }
  }
  function glimmer(c, x, y, t) {
    const r = 9 + Math.sin(t * 9) * 3; circle(c, x, y, r + 9, '#ffe04a55'); circle(c, x, y, r, '#fffbe0');
    circle(c, x - 3, y - 1, 1.8, INK); circle(c, x + 3, y - 1, 1.8, INK);
  }

  const SHOP = { food: ['Food', '#3f9148'], energy: ['Energy', '#d9861c'], ore: ['Ore', '#7a6a8c'], crystal: ['Crystal', '#2585b8'], stable: ['Stable', '#c33d56'], assay: ['Assay', '#5b4bb0'], pub: ['Pub', '#a8512f'] };
  function street(c, G, dev, k) {
    c.fillStyle = '#5d2c60'; c.fillRect(0, 0, 900, 500);
    c.fillStyle = '#cf9a86'; c.fillRect(0, 186, 900, 130);
    c.fillStyle = '#e2b29b'; c.fillRect(0, 192, 900, 112);
    c.strokeStyle = '#cf9a86'; c.lineWidth = 3;
    for (let x = 30; x < 900; x += 70) { c.beginPath(); c.moveTo(x, 192); c.lineTo(x - 16, 304); c.stroke(); }
    for (const d of V.DOORS) {
      const [name, f] = SHOP[d.k], w = d.up ? 172 : 216, x = d.x - w / 2, top = d.up ? 14 : 316, h = 172;
      box(c, x - 4, top - 4, w + 8, h + 8, 12, INK); box(c, x, top, w, h, 9, f);
      c.save(); c.globalAlpha = .22; box(c, x + w * .72, top, w * .28, h, 9, INK); c.restore();
      const dy = d.up ? top + h - 54 : top;
      box(c, d.x - 36, dy, 72, 54, d.up ? [30, 30, 0, 0] : [0, 0, 30, 30], INK);
      const cost = V.RES.includes(d.k) ? '$' + dev.outfitCost(d.k) : d.k === 'stable' ? '$' + G.price.vptj : '';
      const ny = d.up ? top + 32 : top + 88;
      text(c, name, d.x, ny, 27 * k, '#fff', 'center', TITLE);
      if (cost) text(c, cost, d.x + (d.up ? 16 : 0), ny + 36, 24 * k, '#ffe04a');
      if (V.RES.includes(d.k)) icon(c, d.k, d.x - 34 * k, ny + 35, 28 * k);
      if (d.k === 'stable') for (let i = 0; i < Math.min(3, G.store.vptj); i++) bot(c, d.x - 80 + i * 32 + (i ? 64 : 0), 345, .85, null, 0);
      if (d.k === 'pub') text(c, 'ends your turn', d.x, ny + 36, 19 * k, '#ffe9d0');
      if (d.k === 'assay') text(c, 'crystal kit', d.x, ny + 36, 19 * k, '#e6e0ff');
    }
  }
  window.ART = { PC, RC, INK, TITLE, svg, icon, circle, oval, box, poly, text, bot, person, map, street, glimmer };
})();
