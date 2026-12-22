// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../rules.js');

function seed(n) { // mulberry32, so failures repeat
  V.setRandom(() => {
    n = (n + 0x6D2B79F5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}
const four = human => ['blob', 'fox', 'stilt', 'moss'].map((species, i) => ({ name: 'P' + i, species, human: human && i === 0 }));

function sane(G) {
  for (const P of G.players) for (const k of ['money', ...V.RES])
    assert.ok(Number.isInteger(P[k]) && P[k] >= 0, `round ${G.round}: ${P.name}.${k} = ${P[k]}`);
  for (const k in G.store) assert.ok(G.store[k] >= 0, `store.${k} = ${G.store[k]}`);
}
function playAI(rounds) {
  const G = V.newGame(four(false), rounds), stats = { lost: 0, installs: 0, trades: 0, land: 0 };
  while (G.round <= G.rounds) {
    for (const p of [0, 1, 2, 3]) { const f = V.favourite(G, p); if (f !== undefined) G.plots[f].owner = p; }
    if (G.round % 3 === 0 && V.freePlots(G).length) {
      const a = new V.Auction(G, 'land', [1, 1, 1, 1]);
      while (!a.done) a.step(1 / 30, []);
      if (a.winner >= 0) { G.plots[V.freePlots(G)[0]].owner = a.winner; stats.land++; }
      sane(G);
    }
    for (const p of V.ranking(G).reverse()) {
      V.personalEvent(G, p);
      const d = new V.Dev(G, p);
      while (!d.done) d.step(1 / 30, d.aiInput());
      d.events.forEach(e => { if (e.k === 'lost') stats.lost++; if (e.k === 'install') stats.installs++; });
      sane(G);
    }
    V.produce(G, V.colonyEvent(G)); sane(G);
    for (const r of V.RES) {
      const a = new V.Auction(G, r, G.players.map(P => V.defaultRole(G, P.i, r)));
      let n = 0;
      while (!a.done) { a.step(1 / 30, []); assert.ok(++n < 20000, 'auction never ends'); }
      stats.trades += a.events.filter(e => e.k === 'trade').length;
      sane(G);
    }
    V.endRound(G);
  }
  return { G, stats };
}

test('computer players finish whole games with a sound economy', () => {
  for (const rounds of [6, 12]) {
    const totals = [];
    let lost = 0, installs = 0;
    for (let s = 1; s <= 60; s++) {
      seed(s);
      const { G, stats } = playAI(rounds);
      totals.push(V.colony(G)); lost += stats.lost; installs += stats.installs;
      assert.ok(stats.trades > 10);
    }
    totals.sort((a, b) => a - b);
    console.log(rounds, 'rounds: colony min/median/max', totals[0], totals[30], totals[59], 'installs', installs / 60, 'lost', lost / 60);
    assert.ok(lost < installs / 10, 'computer players should rarely lose robots');
  }
});

test('hunger shortens the turn', () => {
  seed(1);
  const G = V.newGame(four(true), 6);
  const full = new V.Dev(G, 1).max;
  G.players[2].food = 0;
  assert.ok(new V.Dev(G, 2).max < full / 2);
});

test('a player can buy, outfit and install by walking', () => {
  seed(3);
  const G = V.newGame(four(true), 6);
  const i = 20; G.plots[i].owner = 0;
  const d = new V.Dev(G, 0), money = G.players[0].money;
  const go = (goal, until) => { let n = 0; while (!until()) { d.step(1 / 60, d.steer(goal)); assert.ok(++n < 3000 && !d.done); } };
  go({ door: 'stable' }, () => d.carry);
  go({ door: 'food' }, () => d.carry.res);
  assert.equal(G.players[0].money, money - 125);
  const c = V.centre(i);
  go({ scene: 'map', ...c }, () => Math.hypot(d.x - c.x, d.y - c.y) < 8 && d.scene === 'map');
  d.step(1 / 60, { dx: 0, dy: 0, act: true });
  assert.equal(G.plots[i].res, 'food');
  assert.equal(d.carry, null);
});

test('steering reaches every plot from every plot', () => {
  seed(4);
  const G = V.newGame(four(true), 6);
  for (let a = 0; a < 45; a++) for (let b = 0; b < 45; b++) {
    if (a === V.TOWN || b === V.TOWN) continue;
    const d = new V.Dev(G, 0); d.time = 1e6; d.critterAt = -1; d.scene = 'map';
    Object.assign(d, V.centre(a));
    let n = 0, s;
    while (!(s = d.steer({ scene: 'map', ...V.centre(b) })).there) { d.step(1 / 30, s); assert.ok(++n < 1500, `${a} -> ${b} stuck`); }
  }
});

test('plots without energy do not produce', () => {
  seed(5);
  const G = V.newGame(four(true), 6);
  Object.assign(G.plots[0], { owner: 0, res: 'food' });
  G.players[0].energy = 0;
  assert.deepEqual(V.produce(G, null).map(o => [o.n, o.dark]), [[0, true]]);
});

test('auction trades between a human seller and buyer conserve goods and money', () => {
  seed(6);
  const G = V.newGame(four(true), 6);
  G.players[1].human = true; G.players[0].food = 10;
  const money = G.players[0].money + G.players[1].money;
  const a = new V.Auction(G, 'food', [-1, 1, 0, 0]);
  for (let i = 0; i < 90; i++) a.step(1 / 30, [-1, 1]);
  assert.ok(G.players[1].food > 4);
  assert.equal(G.players[0].food + G.players[1].food, 14);
  assert.equal(G.players[0].money + G.players[1].money, money);
});
