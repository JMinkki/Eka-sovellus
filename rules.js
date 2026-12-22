/* V.P.T.J. rules: everything that decides the game, with no drawing or DOM.
   Loaded by index.html as a plain script and by the tests through require(). */
(function (root) {
  'use strict';

  const COLS = 9, ROWS = 5, CELL = 100, TOWN = 22; // town sits in column 4, row 2
  const RES = ['food', 'energy', 'ore', 'crystal'];
  const OUTFIT = { food: 25, energy: 50, ore: 75, crystal: 100 };
  const BASE = { food: 30, energy: 25, ore: 50 };
  const SPREAD = 20;          // gap between the store's buying and selling price
  const MAX_BOTS = 14;        // the stable never holds more than this
  const LAND_VALUE = 500;

  const SPECIES = {
    blob: { name: 'Bloop', money: 1600, perk: 'Starts rich: $1,600. Good for a first game' },
    fox: { name: 'Fox', money: 1000, perk: 'Wins 25% more at the pub' },
    stilt: { name: 'Stilt', money: 1000, perk: 'Walks 12% faster' },
    moss: { name: 'Mossback', money: 1000, perk: 'Gets 4 extra seconds each turn' },
    volt: { name: 'Volt', money: 1000, perk: 'Pays 20% less for outfitting' },
    settler: { name: 'Settler', money: 600, perk: 'Starts poor: $600. For experts' }
  };

  let rnd = Math.random;
  const setRandom = f => { rnd = f; };
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = a => a[Math.floor(rnd() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const col = i => i % COLS, row = i => Math.floor(i / COLS);
  const centre = i => ({ x: col(i) * CELL + CELL / 2, y: row(i) * CELL + CELL / 2 });
  const plotAt = (x, y) => clamp(Math.floor(y / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor(x / CELL), 0, COLS - 1);
  const near = (a, b) => Math.abs(col(a) - col(b)) + Math.abs(row(a) - row(b)) === 1;

  /* ---------- new game ---------- */
  function newGame(setup, rounds) {
    const plots = [];
    for (let i = 0; i < COLS * ROWS; i++) {
      plots.push({ t: col(i) === 4 ? 'river' : 'plain', hills: 0, crystal: 0, owner: -1, res: null, seen: false });
    }
    plots[TOWN].t = 'town';
    // two or three hilly plots on each side of the river
    for (const side of [[0, 3], [5, 8]]) {
      for (let n = 0; n < 5;) {
        const p = plots[ri(0, ROWS - 1) * COLS + ri(side[0], side[1])];
        if (p.t !== 'plain') continue;
        p.t = 'hill'; p.hills = 1 + n % 3; n++;
      }
    }
    // three crystal deposits, fading with distance
    for (let n = 0; n < 3; n++) {
      let c; do c = ri(0, plots.length - 1); while (col(c) === 4);
      plots.forEach((p, i) => {
        if (col(i) === 4) return;
        const d = Math.abs(col(i) - col(c)) + Math.abs(row(i) - row(c));
        p.crystal = Math.max(p.crystal, 3 - d);
      });
    }
    return {
      v: 1, round: 1, rounds,
      players: setup.map((s, i) => ({
        i, name: s.name, species: s.species, human: s.human,
        money: SPECIES[s.species].money, food: 4, energy: 2, ore: 0, crystal: 0
      })),
      plots,
      store: { food: 8, energy: 8, ore: 8, vptj: MAX_BOTS },
      price: { food: 30, energy: 25, ore: 50, crystal: 100, vptj: 100 }
    };
  }

  /* ---------- standing ---------- */
  const foodNeed = round => 3 + Math.floor((round - 1) / 4);
  const plotsOf = (G, p) => G.plots.filter(q => q.owner === p);
  // plots that need a unit of energy to run
  const energyNeed = (G, p) => plotsOf(G, p).filter(q => q.res && q.res !== 'energy').length;
  function need(G, p, res) {
    if (res === 'food') return G.round >= G.rounds ? 0 : foodNeed(G.round + 1);
    if (res === 'energy') return G.round >= G.rounds ? 0 : energyNeed(G, p) + 1;
    return 0;
  }
  function worth(G, p) {
    const P = G.players[p], own = plotsOf(G, p);
    const land = own.length * LAND_VALUE;
    const bots = own.reduce((s, q) => s + (q.res ? 35 + OUTFIT[q.res] : 0), 0);
    const goods = RES.reduce((s, r) => s + P[r] * G.price[r], 0);
    return { money: P.money, land: land + bots, goods, total: P.money + land + bots + goods };
  }
  const ranking = G => G.players.map(p => p.i).sort((a, b) => worth(G, b).total - worth(G, a).total || a - b);
  const colony = G => G.players.reduce((s, p) => s + worth(G, p.i).total, 0);
  function verdict(G) {
    const perRound = colony(G) / G.rounds;
    const T = G.rounds <= 6 ? [3700, 4300, 4900] : [3900, 4600, 5200];
    if (perRound < T[0]) return ['The colony failed', 'The supply ship takes everyone home. Nobody waves.'];
    if (perRound < T[1]) return ['The colony survives', 'Life is hard, but the lights stay on until the next ship.'];
    if (perRound < T[2]) return ['The colony thrives', 'New settlers are already queueing for a ticket.'];
    return ['A golden colony', 'They will name a moon after this place.'];
  }

  /* ---------- land ---------- */
  function baseYield(q, res) {
    if (res === 'food') return { river: 4, plain: 2, hill: 1 }[q.t] || 0;
    if (res === 'energy') return { river: 2, plain: 3, hill: 1 }[q.t] || 0;
    if (res === 'ore') return q.t === 'river' ? 0 : q.t === 'hill' ? 1 + q.hills : 1;
    return q.t === 'river' ? 0 : q.crystal;
  }
  const canInstall = (q, res) => !(q.t === 'river' && (res === 'ore' || res === 'crystal'));
  const freePlots = G => G.plots.map((q, i) => i).filter(i => G.plots[i].owner < 0 && i !== TOWN);
  function landRating(G, p, i) {
    const q = G.plots[i];
    let v = Math.max(baseYield(q, 'food') * 28, baseYield(q, 'energy') * 26, baseYield(q, 'ore') * 45,
      q.seen ? baseYield(q, 'crystal') * 95 : 0);
    if (q.t === 'river' && !G.plots.some(o => o.owner === p && o.t === 'river')) v += 90;
    G.plots.forEach((o, j) => { if (o.owner === p && near(i, j)) v += 15; });
    const c = centre(i), t = centre(TOWN);
    return v - Math.hypot(c.x - t.x, c.y - t.y) * 0.08;
  }
  function favourite(G, p) {
    return freePlots(G).sort((a, b) => landRating(G, p, b) - landRating(G, p, a) || a - b)[0];
  }

  /* ---------- events ---------- */
  // Bad luck never hits last place and good luck never helps the leader.
  function personalEvent(G, p) {
    if (rnd() > 0.3) return null;
    const P = G.players[p], rank = ranking(G), m = 25 * (1 + Math.floor((G.round - 1) / 3));
    const own = plotsOf(G, p);
    const good = [
      () => { P.food += 3; P.energy += 2; return 'A parcel from home: 3 food and 2 energy.'; },
      () => { P.money += 4 * m; return `Your moss sculpture wins the colony art prize. You get $${4 * m}.`; },
      () => { P.money += 6 * m; return `A museum buys the old boot you dug up for $${6 * m}.`; },
      () => { P.ore += 2; return 'You trip over a rock. It is 2 units of ore.'; },
      () => { const a = own.filter(q => q.res === 'food').length * m; if (!a) return null; P.money += a; return `Farm support pays $${a} for your food plots.`; }
    ];
    const bad = [
      () => { const a = Math.min(P.money, 3 * m); P.money -= a; return `Space moths ate your winter coat. A new one costs $${a}.`; },
      () => { if (P.food < 2) return null; const a = Math.floor(P.food / 2); P.food -= a; return `Something with many legs got into your pantry and ate ${a} food.`; },
      () => { const n = own.filter(q => q.res).length; const a = Math.min(P.money, n * m); if (!a) return null; P.money -= a; return `Your robots need new bolts. The repair bill is $${a}.`; },
      () => { const a = Math.min(P.money, 4 * m); P.money -= a; return `You lose a bet about how many moons there are. Pay $${a}.`; }
    ];
    let list = rank[0] === p ? bad : rank[rank.length - 1] === p ? good : rnd() < 0.5 ? good : bad;
    const text = pick(list)();
    return text && { good: list === good, text };
  }

  const COLONY_EVENTS = {
    pests: 'Pests! One food plot loses its whole harvest.',
    storm: 'Rain at last. Every food plot grows 2 extra, but energy plots lose 1.',
    flare: 'Solar flare. Every energy plot collects 3 extra.',
    quake: 'Planetquake. Ore and crystal mines dig only half as much.',
    pirates: 'Pirates land at night and steal all the crystal in the colony.',
    fire: 'Fire in the store. All its food, energy and ore are gone.',
    meteor: 'A meteor strikes and leaves a rich crystal deposit in its crater.'
  };
  function colonyEvent(G) {
    if (rnd() > 0.55) return null;
    const k = pick(Object.keys(COLONY_EVENTS));
    const ev = { k, text: COLONY_EVENTS[k], plot: -1 };
    if (k === 'pests') {
      const c = G.plots.map((q, i) => i).filter(i => G.plots[i].res === 'food');
      if (!c.length) return null;
      ev.plot = pick(c);
    }
    if (k === 'pirates' && !G.players.some(p => p.crystal) && !G.plots.some(q => q.res === 'crystal')) return null;
    if (k === 'quake' && !G.plots.some(q => q.res === 'ore' || q.res === 'crystal')) return null;
    if (k === 'fire') Object.assign(G.store, { food: 0, energy: 0, ore: 0 });
    if (k === 'meteor') {
      let i; do i = ri(0, G.plots.length - 1); while (col(i) === 4);
      ev.plot = i;
      Object.assign(G.plots[i], { crystal: 4, seen: true, res: null });
    }
    return ev;
  }

  /* ---------- production ---------- */
  // Returns one entry per working plot; goods are added to the players here.
  function produce(G, ev) {
    const out = [], k = ev && ev.k;
    for (const P of G.players) {
      const left = { food: Math.ceil(P.food / 2), energy: 0 };
      const mine = G.plots.map((q, i) => i).filter(i => G.plots[i].owner === P.i && G.plots[i].res);
      const count = {};
      mine.forEach(i => { count[G.plots[i].res] = (count[G.plots[i].res] || 0) + 1; });
      const order = mine.filter(i => G.plots[i].res !== 'energy').sort(() => rnd() - 0.5);
      const powered = new Set(order.slice(0, P.energy));
      left.energy = Math.ceil((P.energy - powered.size) * 0.75);
      P.food = left.food; P.energy = left.energy;
      for (const i of mine) {
        const q = G.plots[i], r = q.res;
        if (r !== 'energy' && !powered.has(i)) { out.push({ i, res: r, n: 0, dark: true }); continue; }
        let n = baseYield(q, r);
        if (n > 0) {
          n += pick([-1, 0, 0, 0, 1]);
          if (mine.some(j => near(i, j) && G.plots[j].res === r)) n++;
          n += Math.floor(count[r] / 3);
        }
        if (k === 'storm') n += r === 'food' ? 2 : r === 'energy' ? -1 : 0;
        if (k === 'flare' && r === 'energy') n += 3;
        if (k === 'quake' && (r === 'ore' || r === 'crystal')) n = Math.floor(n / 2);
        if (k === 'pests' && ev.plot === i) n = 0;
        n = clamp(n, 0, 8);
        P[r] += n;
        out.push({ i, res: r, n, dark: false });
      }
      if (k === 'pirates') P.crystal = 0;
    }
    return out;
  }

  /* ---------- end of round ---------- */
  function endRound(G) {
    const S = G.store;
    // the stable builds new robots from ore, two units each
    while (S.vptj < MAX_BOTS && S.ore >= 2) { S.vptj++; S.ore -= 2; }
    const total = r => G.players.reduce((s, p) => s + p[r], 0) + S[r];
    const move = (r, demand) => {
      const target = BASE[r] * clamp((demand + 1) / (total(r) + 1), 0.5, 2.5);
      G.price[r] = Math.max(10, Math.round((2 * G.price[r] + target) / 3));
    };
    move('food', 4 * foodNeed(G.round + 1));
    move('energy', 4 + G.players.reduce((s, p) => s + energyNeed(G, p.i), 0));
    move('ore', 2 * (MAX_BOTS - S.vptj) + 8);
    G.price.crystal = 50 + 4 * ri(0, 25);
    G.price.vptj = clamp(Math.round(G.price.ore / 5) * 10, 60, 300);
    G.round++;
  }

  /* ---------- development turn: one player walking around ---------- */
  const DOORS = [
    { k: 'food', x: 140, up: true }, { k: 'energy', x: 335, up: true },
    { k: 'ore', x: 565, up: true }, { k: 'crystal', x: 760, up: true },
    { k: 'stable', x: 200, up: false }, { k: 'assay', x: 450, up: false }, { k: 'pub', x: 700, up: false }
  ];
  const STREET = { top: 200, bottom: 300, door: 40, inTop: 160, inBottom: 340 };

  // Does the straight line from a to b cross the town?
  function hitsTown(a, b) {
    const c = centre(TOWN);
    for (let i = 0; i <= 60; i++) {
      const x = a.x + (b.x - a.x) * i / 60, y = a.y + (b.y - a.y) * i / 60;
      if (Math.abs(x - c.x) < 52 && Math.abs(y - c.y) < 52) return true;
    }
    return false;
  }

  class Dev {
    constructor(G, p) {
      this.G = G; this.p = p;
      const P = G.players[p], n = foodNeed(G.round), ate = Math.min(n, P.food);
      P.food -= ate;
      this.hungry = n - ate;
      this.max = this.time = Math.round(12 + 30 * ate / n) + (P.species === 'moss' ? 4 : 0);
      this.scene = 'town'; this.x = 450; this.y = 250;
      this.carry = null;   // the robot walking behind you: { res }
      this.kit = false;    // sampling kit from the assay office
      this.critter = null;
      this.critterAt = rnd() < 0.55 ? this.max * (0.25 + rnd() * 0.5) : -1;
      this.bx = this.x; this.by = this.y; this.face = 1; this.walk = 0;
      this.done = false; this.events = [];
    }
    say(k, text) { this.events.push({ k, text }); }
    outfitCost(res) {
      return Math.round(OUTFIT[res] * (this.G.players[this.p].species === 'volt' ? 0.8 : 1));
    }
    step(dt, inp) {
      if (this.done) return;
      this.time -= dt;
      if (this.time <= 0) {
        this.time = 0; this.done = true;
        if (this.carry) { this.carry = null; this.say('lost', 'Out of time. Your V.P.T.J. wandered off into the hills!'); }
        else this.say('end', 'Out of time.');
        return;
      }
      const P = this.G.players[this.p];
      let { dx, dy } = inp;
      const len = Math.hypot(dx, dy);
      if (len > 0) {
        dx /= len; dy /= len;
        if (Math.abs(dx) > 0.1) this.face = Math.sign(dx);
        this.walk += dt;
        let v = this.scene === 'town' ? 185 : 125;
        if (this.scene === 'map') v *= { river: 0.6, hill: 0.75 }[this.G.plots[plotAt(this.x, this.y)].t] || 1;
        if (P.species === 'stilt') v *= 1.12;
        if (this.carry) v *= 0.9;
        this.scene === 'town' ? this.moveTown(dx * v * dt, dy * v * dt) : this.moveMap(dx * v * dt, dy * v * dt);
      }
      if (this.done) return;
      // the robot trots along behind
      const gx = this.x - this.bx, gy = this.y - this.by, g = Math.hypot(gx, gy), keep = 44;
      if (g > keep) { this.bx += gx * (1 - keep / g); this.by += gy * (1 - keep / g); }
      this.stepCritter(dt);
      if (inp.act && this.scene === 'map') this.act();
    }
    moveTown(mx, my) {
      const S = STREET;
      const nx = this.x + mx, ny = this.y + my;
      const inStreet = this.y >= S.top && this.y <= S.bottom;
      if (inStreet) this.x = nx;
      else {
        const d = DOORS.find(d => Math.abs(d.x - this.x) <= S.door);
        this.x = d ? clamp(nx, d.x - S.door, d.x + S.door) : nx;
      }
      const door = DOORS.find(d => Math.abs(d.x - this.x) <= S.door && (d.up ? ny < S.top : ny > S.bottom));
      this.y = door ? ny : clamp(ny, S.top, S.bottom);
      if (door && (this.y <= S.inTop || this.y >= S.inBottom)) {
        this.y = door.up ? S.top + 12 : S.bottom - 12;
        this.enter(door.k);
        this.say('door');
      }
      if (this.x < 15 || this.x > 885) {
        const right = this.x > 450, c = centre(TOWN);
        this.scene = 'map';
        this.x = c.x + (right ? 58 : -58); this.y = c.y;
        this.bx = this.x - (right ? 30 : -30); this.by = this.y;
        this.say('scene');
      }
    }
    moveMap(mx, my) {
      this.x = clamp(this.x + mx, 14, COLS * CELL - 14);
      this.y = clamp(this.y + my, 20, ROWS * CELL - 14);
      const c = centre(TOWN);
      if (Math.abs(this.x - c.x) < 48 && Math.abs(this.y - c.y) < 48) {
        const right = this.x > c.x;
        this.scene = 'town'; this.x = right ? 850 : 50; this.y = 250;
        this.bx = this.x; this.by = this.y;
        this.say('scene');
      }
    }
    enter(k) {
      const G = this.G, P = G.players[this.p];
      if (k === 'stable') {
        if (this.carry) return this.say('no', 'One V.P.T.J. at a time.');
        if (!G.store.vptj) return this.say('no', 'The stable is empty. It needs ore to build more.');
        if (P.money < G.price.vptj) return this.say('no', `You need $${G.price.vptj} for a V.P.T.J.`);
        P.money -= G.price.vptj; G.store.vptj--; this.kit = false;
        this.carry = { res: null };
        return this.say('buy', 'Now outfit it in one of the shops across the street.');
      }
      if (k === 'assay') {
        if (this.carry) return this.say('no', 'Robots are not allowed in the lab.');
        this.kit = true;
        return this.say('buy', 'You have a sampling kit. Use it on any plot to look for crystal.');
      }
      if (k === 'pub') {
        if (this.carry) return this.say('no', 'The pub does not serve robots.');
        const base = 50 * (1 + Math.floor((G.round - 1) / 4));
        let win = Math.min(250, Math.round(base * (0.5 + rnd()) + this.time * 3));
        if (P.species === 'fox') win = Math.round(win * 1.25);
        P.money += win; this.won = win; this.done = true;
        return this.say('win', `${P.name} wins $${win} at the pub and calls it a day.`);
      }
      if (!this.carry) return this.say('no', 'Buy a V.P.T.J. at the stable first.');
      if (this.carry.res === k) return this.say('no', 'It is already outfitted for that.');
      const cost = this.outfitCost(k);
      if (P.money < cost) return this.say('no', `Outfitting costs $${cost}.`);
      P.money -= cost; this.carry.res = k;
      this.say('buy', 'Outfitted. Leave town and install it on one of your plots.');
    }
    // What the action button would do here, or null.
    canAct() {
      if (this.scene !== 'map') return null;
      const q = this.G.plots[plotAt(this.x, this.y)];
      if (q.t === 'town') return null;
      if (this.kit) return 'Take sample';
      if (q.owner !== this.p) return null;
      if (this.carry) return this.carry.res ? (q.res ? 'Swap robots' : 'Install') : null;
      return q.res ? 'Pick up robot' : null;
    }
    act() {
      const what = this.canAct(), i = plotAt(this.x, this.y), q = this.G.plots[i];
      if (!what) {
        if (this.carry) this.say('no', this.carry.res ? 'This is not your plot.' : 'Outfit your V.P.T.J. in town first.');
        return;
      }
      if (what === 'Take sample') {
        this.kit = false; q.seen = true;
        const n = q.t === 'river' ? 0 : q.crystal;
        return this.say('buy', 'Crystal here: ' + ['none', 'low', 'medium', 'high', 'very high'][n] + '.');
      }
      if (what === 'Pick up robot') {
        this.carry = { res: q.res }; q.res = null; this.bx = this.x; this.by = this.y;
        return this.say('buy', 'The robot is following you again.');
      }
      if (!canInstall(q, this.carry.res)) return this.say('no', 'You cannot mine in a river.');
      const old = q.res;
      q.res = this.carry.res;
      this.carry = old ? { res: old } : null;
      this.say('install', 'Installed. It starts work this round.');
    }
    stepCritter(dt) {
      const el = this.max - this.time;
      if (this.critterAt > 0 && el > this.critterAt) {
        this.critterAt = -1;
        const hills = this.G.plots.map((q, i) => i).filter(i => this.G.plots[i].t === 'hill');
        if (hills.length) { const c = centre(pick(hills)); this.critter = { x: c.x, y: c.y, t: 10 }; }
      }
      const c = this.critter;
      if (!c) return;
      c.t -= dt;
      if (c.t <= 0) { this.critter = null; return; }
      if (this.scene === 'map' && !this.carry && Math.hypot(c.x - this.x, c.y - this.y) < 32) {
        const m = 100 + 50 * Math.floor((this.G.round - 1) / 3);
        this.G.players[this.p].money += m; this.critter = null;
        this.say('win', `You catch the glimmer! It pays you $${m} to let it go.`);
      }
    }
    // Direction to walk for a goal: {door:'pub'}, {scene:'town',x,y} or {scene:'map',x,y}
    steer(goal) {
      const stop = { dx: 0, dy: 0, there: true };
      if (goal.door || goal.scene === 'town') {
        if (this.scene === 'map') { const c = centre(TOWN); return this.toward(c.x, c.y); }
        if (!goal.door) return this.toward(goal.x, goal.y);
        const d = DOORS.find(d => d.k === goal.door);
        const inStreet = this.y >= STREET.top && this.y <= STREET.bottom;
        if (inStreet && Math.abs(d.x - this.x) > 12) return { dx: Math.sign(d.x - this.x), dy: 0 };
        return { dx: 0, dy: d.up ? -1 : 1 };
      }
      if (this.scene === 'town') {
        if (this.y < STREET.top || this.y > STREET.bottom) return { dx: 0, dy: this.y < 250 ? 1 : -1 };
        return { dx: goal.x < 450 ? -1 : 1, dy: 0 };
      }
      // walk around the town instead of through it
      if (hitsTown(this, goal)) {
        const c = centre(TOWN);
        const cost = w => Math.hypot(w.x - this.x, w.y - this.y) + Math.hypot(w.x - goal.x, w.y - goal.y) + (hitsTown(w, goal) ? 80 : 0);
        const way = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => ({ x: c.x + x * 62, y: c.y + y * 62 }))
          .filter(w => Math.hypot(w.x - this.x, w.y - this.y) > 4 && !hitsTown(this, w))
          .sort((a, b) => cost(a) - cost(b))[0];
        if (way) return { dx: way.x - this.x, dy: way.y - this.y };
      }
      if (Math.hypot(goal.x - this.x, goal.y - this.y) < 6) return stop;
      return this.toward(goal.x, goal.y);
    }
    toward(x, y) {
      const dx = x - this.x, dy = y - this.y;
      return Math.hypot(dx, dy) < 5 ? { dx: 0, dy: 0, there: true } : { dx, dy };
    }
    // The computer player decides again every step from what it sees.
    aiInput() {
      const G = this.G, P = G.players[this.p];
      const empty = G.plots.map((q, i) => i).filter(i => G.plots[i].owner === this.p && !G.plots[i].res);
      let goal;
      if (this.carry && this.carry.res) {
        const ok = empty.filter(i => canInstall(G.plots[i], this.carry.res))
          .sort((a, b) => baseYield(G.plots[b], this.carry.res) - baseYield(G.plots[a], this.carry.res));
        if (!ok.length) return { dx: 0, dy: 0 };
        const c = centre(ok[0]);
        const s = this.steer({ scene: 'map', x: c.x, y: c.y });
        return { dx: s.dx, dy: s.dy, act: !!s.there };
      }
      if (this.carry) goal = { door: aiChoice(G, this.p, empty, P.money, this) };
      else {
        const res = empty.length && aiChoice(G, this.p, empty, P.money - G.price.vptj, this);
        const spend = res ? G.price.vptj + this.outfitCost(res) : 0;
        goal = res && G.store.vptj && P.money >= spend + 40 && this.time > 13 ? { door: 'stable' } : { door: 'pub' };
      }
      return this.steer(goal);
    }
  }

  // Which outfit earns the computer most right now, given what it can pay.
  function aiChoice(G, p, empty, money, dev) {
    const own = plotsOf(G, p);
    const makes = r => own.filter(q => q.res === r).reduce((s, q) => s + baseYield(q, r), 0);
    const short = { food: foodNeed(G.round + 1) - makes('food'), energy: energyNeed(G, p) + 1 - makes('energy') };
    let best = null, bv = -1;
    for (const r of RES) {
      if (dev.outfitCost(r) > money) continue;
      for (const i of empty) {
        const q = G.plots[i];
        if (!canInstall(q, r)) continue;
        if (r === 'crystal' && !q.seen) continue;
        let v = baseYield(q, r) * G.price[r] - (r === 'energy' ? 0 : G.price.energy);
        if (short[r] > 0) v = v * 1.5 + 60;
        if (v > bv) { bv = v; best = r; }
      }
    }
    return best || (dev.carry ? 'food' : null);
  }

  /* ---------- auction ---------- */
  // role: 1 buys (walks up from the bottom), -1 sells (walks down from the top), 0 sits out
  function defaultRole(G, p, res) {
    const P = G.players[p], n = need(G, p, res);
    if (res === 'crystal' || res === 'ore') return P[res] > 0 ? -1 : 0;
    return P[res] > n ? -1 : P[res] < n ? 1 : 0;
  }
  class Auction {
    constructor(G, res, roles) {
      this.G = G; this.res = res; this.land = res === 'land';
      this.lo = this.land ? 100 + 20 * ri(0, 5) + 15 * G.round : G.price[res];
      this.max = this.time = this.land ? 11 : 14;
      this.gap = 0; this.streak = 0; this.last = null; this.done = false; this.events = [];
      this.hi = this.ceiling();
      this.pl = G.players.map((P, i) => ({
        role: roles[i], pos: roles[i] < 0 ? this.hi + this.off() : this.lo - this.off(),
        keep: this.land ? 0 : need(G, i, res), nerve: 0.5 + rnd() * 0.5,
        limit: this.land ? Math.min(P.money * 0.45, this.lo + rnd() * 260) : 0
      }));
    }
    off() { return (this.ceiling() - this.lo) * 0.1; }       // waiting zone beyond the price range
    storeSells() { return !this.land && this.res !== 'crystal' && this.G.store[this.res] > 0; }
    ceiling() {
      if (this.land) return this.lo + 400;
      if (this.storeSells()) return this.lo + SPREAD;
      return this.lo + Math.max(60, Math.round(this.lo * 1.2));
    }
    bid(i) { const a = this.pl[i]; return a.role > 0 && a.pos >= this.lo - 0.01 ? a.pos : -1; }
    ask(i) { const a = this.pl[i]; return a.role < 0 && a.pos <= this.hi + 0.01 ? a.pos : Infinity; }
    best() {
      let b = -1, s = -1;
      this.pl.forEach((a, i) => {
        if (this.bid(i) >= 0 && (b < 0 || this.bid(i) > this.bid(b))) b = i;
        if (this.ask(i) < Infinity && (s < 0 || this.ask(i) < this.ask(s))) s = i;
      });
      return { b, s };
    }
    step(dt, moves) {
      if (this.done) return;
      const G = this.G, res = this.res;
      const hi = this.ceiling();
      if (hi !== this.hi) { // the store ran out (or got stock): stretch the range
        this.pl.forEach(a => { if (a.role < 0 && a.pos > this.hi) a.pos = hi + this.off(); a.pos = Math.min(a.pos, hi + this.off()); });
        this.hi = hi;
      }
      const range = hi - this.lo, off = this.off(), was = this.best();
      this.pl.forEach((a, i) => {
        if (!a.role) return;
        const P = G.players[i], m = P.human && moves[i] !== undefined ? moves[i] : this.aiMove(i);
        let v = a.pos + m * range / 4 * dt;
        if (a.role > 0) {
          v = clamp(v, this.lo - off, Math.min(hi, Math.max(this.lo - off, P.money)));
          if (was.s >= 0) v = Math.min(v, Math.max(a.pos, this.ask(was.s)));
        } else {
          v = clamp(v, this.lo, hi + off);
          if (was.b >= 0) v = Math.max(v, Math.min(a.pos, this.bid(was.b)));
        }
        a.pos = v;
      });
      const deal = this.land ? null : this.findDeal();
      this.time -= dt * (deal ? 0.25 : 1);
      this.last = deal;
      if (deal) {
        this.gap -= dt;
        if (this.gap <= 0) { this.trade(deal); this.streak++; this.gap = Math.max(0.16, 0.5 - this.streak * 0.05); }
      } else { this.streak = 0; this.gap = 0.25; }
      if (!this.land && !this.possible()) this.time = Math.min(this.time, 0.6);
      if (this.time <= 0) { this.time = 0; this.done = true; if (this.land) this.settleLand(); }
    }
    possible() { // could anybody still trade?
      const b = this.pl.some(a => a.role > 0), s = this.pl.some(a => a.role < 0);
      return s || (b && this.storeSells());
    }
    findDeal() {
      const { b, s } = this.best(), eps = 0.5;
      const pays = (i, price) => this.G.players[i].money >= price;
      if (b >= 0 && s >= 0 && this.bid(b) >= this.ask(s) - eps) {
        const price = Math.round(this.ask(s));
        if (pays(b, price)) return { b, s, price };
      }
      if (s >= 0 && this.ask(s) <= this.lo + eps) return { b: -1, s, price: this.lo };
      if (b >= 0 && this.storeSells() && this.bid(b) >= this.hi - eps && pays(b, this.hi)) return { b, s: -1, price: this.hi };
      return null;
    }
    trade({ b, s, price }) {
      const G = this.G, r = this.res;
      if (s >= 0) {
        const P = G.players[s], a = this.pl[s];
        P[r]--; P.money += price;
        if (P[r] <= 0) a.role = 0;
        else if (P[r] === a.keep) { // step back once before selling what you need yourself
          a.pos = this.hi + this.off(); a.keep = 0;
          if (P.human) this.events.push({ k: 'no', text: `${P.name} stops: the rest is needed next round. Walk down again to sell it anyway.` });
          else a.role = 0;
        }
      } else G.store[r]--;
      if (b >= 0) {
        const P = G.players[b];
        P[r]++; P.money -= price;
        if (!P.human && P[r] >= this.pl[b].keep) this.pl[b].role = 0;
      } else if (r !== 'crystal') G.store[r]++;
      this.events.push({ k: 'trade' });
    }
    aiMove(i) {
      const a = this.pl[i], t = 1 - this.time / this.max;
      if (this.land) return a.pos < Math.min(a.limit, this.lo + (this.hi - this.lo) * t * 1.2) ? 1 : 0;
      const range = this.hi - this.lo;
      if (a.role > 0) {
        const goal = this.lo + range * Math.min(1, t * 1.5) * (this.storeSells() ? 1 : a.nerve);
        return a.pos < goal ? 1 : 0;
      }
      return a.pos > this.hi - range * Math.min(1, t * 1.6 * a.nerve + t * 0.4) ? -1 : 0;
    }
    settleLand() {
      const { b } = this.best();
      this.winner = b;
      if (b >= 0) { this.price = Math.min(this.G.players[b].money, Math.round(this.bid(b))); this.G.players[b].money -= this.price; }
    }
  }

  const api = {
    COLS, ROWS, CELL, TOWN, RES, OUTFIT, SPECIES, DOORS, STREET, MAX_BOTS,
    setRandom, rnd: () => rnd(), ri, clamp, centre, plotAt, newGame, foodNeed, energyNeed, need, plotsOf, worth, ranking,
    colony, verdict, baseYield, freePlots, landRating, favourite, personalEvent, colonyEvent, produce,
    endRound, Dev, Auction, defaultRole
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VPTJ = api;
})(typeof self !== 'undefined' ? self : this);
