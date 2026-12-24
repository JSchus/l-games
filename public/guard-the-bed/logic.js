/* Guard the Bed: game rules (no page code), by L.
 *
 * Four teams live on floating sky islands. Each team has a bed, a spawner
 * that drops iron and gold, a block merchant and an effects merchant.
 * Build bridges, wall in your bed and break the other beds. While your bed
 * stands you come back after a fall; once it's broken, you don't. Last team
 * standing wins. In this first version you play against 3 computer teams.
 *
 * Everything here is pure (no page code): game.js draws it and reads the
 * buttons. Loaded in the page as window.GuardTheBed, and by the tests via
 * module.exports.
 */
(function (root) {
  "use strict";

  /* ---------------------------------------------------------------- */
  /* Numbers                                                           */
  /* ---------------------------------------------------------------- */

  const SIZE = 33;
  const CENTER = 16;
  const MATCH_SECONDS = 360;
  const GOLD_RUSH_AT = 120; // 4:00 left: spawners twice as fast
  const BED_COLLAPSE_AT = 240; // 2:00 left: every bed breaks
  const BED_HP = 5;
  const PLAYER_HP = 10;
  const RESPAWN_SECONDS = 4;
  const SPEED = 3.6; // tiles per second
  const HIT_COOLDOWN = 0.4;
  const PLACE_COOLDOWN = 0.18;
  const HIT_RANGE = 1.15;
  const KNOCKBACK = 7;
  const RADIUS = 0.3;

  /** Tile kinds. */
  const T = { VOID: 0, GRASS: 1, PLANK: 2, WOOL: 3, WOOD: 4, STONE: 5, BED: 6, SHOP_BLOCKS: 7, SHOP_EFFECTS: 8, SPAWNER: 9 };
  const WALLS = {
    wool: { tile: T.WOOL, hp: 2, name: "Wool wall", emoji: "🧶" },
    wood: { tile: T.WOOD, hp: 4, name: "Wood wall", emoji: "🪵" },
    stone: { tile: T.STONE, hp: 7, name: "Stone wall", emoji: "🪨" },
  };
  const WALL_ORDER = ["wool", "wood", "stone"];
  const TILE_WALL = { [T.WOOL]: "wool", [T.WOOD]: "wood", [T.STONE]: "stone" };

  const TEAMS = [
    { id: "blue", name: "Blue", color: "#3b82f6", light: "#93c5fd" },
    { id: "red", name: "Red", color: "#ef4444", light: "#fca5a5" },
    { id: "green", name: "Green", color: "#22c55e", light: "#86efac" },
    { id: "yellow", name: "Yellow", color: "#eab308", light: "#fde047" },
  ];
  /** Base island centres: you (Blue) top left, then clockwise. */
  const BASES = [
    { cx: 6, cy: 6 },
    { cx: 26, cy: 6 },
    { cx: 26, cy: 26 },
    { cx: 6, cy: 26 },
  ];
  const SIDE_ISLANDS = [
    { cx: 16, cy: 6 },
    { cx: 26, cy: 16 },
    { cx: 16, cy: 26 },
    { cx: 6, cy: 16 },
  ];

  /* ---------------------------------------------------------------- */
  /* Characters (win games to unlock them)                             */
  /* ---------------------------------------------------------------- */

  const CHARACTERS = [
    { id: "bear", name: "Bear Buddy", emoji: "🐻", wins: 0, perk: "Big hugs: +2 health", mods: { hp: 2 } },
    { id: "fox", name: "Swift Fox", emoji: "🦊", wins: 1, perk: "Runs 10% faster", mods: { speed: 1.1 } },
    { id: "frog", name: "Bridge Frog", emoji: "🐸", wins: 2, perk: "Starts with 16 planks", mods: { planks: 16 } },
    { id: "panda", name: "Panda Guard", emoji: "🐼", wins: 3, perk: "Starts with 8 wool walls", mods: { wool: 8 } },
    { id: "robot", name: "Robo Digger", emoji: "🤖", wins: 5, perk: "Breaks blocks 50% faster", mods: { breaker: 1.5 } },
    { id: "dragon", name: "Tiny Dragon", emoji: "🐉", wins: 8, perk: "Hits 25% harder", mods: { damage: 1.25 } },
    { id: "unicorn", name: "Lucky Unicorn", emoji: "🦄", wins: 12, perk: "Picks up double gold", mods: { gold: 2 } },
  ];
  const charById = (id) => CHARACTERS.find((c) => c.id === id);

  /* ---------------------------------------------------------------- */
  /* The two merchants                                                 */
  /* ---------------------------------------------------------------- */

  const MERCHANTS = {
    blocks: { name: "Brick Badger", emoji: "🦡", sells: "Blocks to build with" },
    effects: { name: "Potion Owl", emoji: "🦉", sells: "Effects that last the whole game" },
  };
  const BLOCK_ITEMS = [
    { id: "plank", name: "8 planks", emoji: "🟫", cost: { iron: 4 }, gives: 8, note: "Bridges over the sky" },
    { id: "wool", name: "4 wool walls", emoji: "🧶", cost: { iron: 6 }, gives: 4, note: "2 hits to break" },
    { id: "wood", name: "4 wood walls", emoji: "🪵", cost: { gold: 3 }, gives: 4, note: "4 hits to break" },
    { id: "stone", name: "4 stone walls", emoji: "🪨", cost: { gold: 6 }, gives: 4, note: "7 hits to break" },
  ];
  const EFFECT_ITEMS = [
    { id: "speed", name: "Speed", emoji: "⚡", cost: { gold: 5 }, note: "Run 25% faster" },
    { id: "strength", name: "Strength", emoji: "💪", cost: { gold: 7 }, note: "Hit 50% harder" },
    { id: "tough", name: "Tough skin", emoji: "🛡️", cost: { gold: 7 }, note: "Take 40% less damage" },
    { id: "health", name: "Big heart", emoji: "❤️", cost: { gold: 6 }, note: "+5 health" },
    { id: "breaker", name: "Fast breaking", emoji: "⛏️", cost: { gold: 5 }, note: "Break blocks twice as fast" },
  ];
  const SHOPS = { blocks: BLOCK_ITEMS, effects: EFFECT_ITEMS };

  /* ---------------------------------------------------------------- */
  /* Computer players                                                  */
  /* ---------------------------------------------------------------- */

  const DIFFICULTY = {
    easy: { name: "Easy", speed: 0.8, react: 0.55, think: 0.45, attackAt: 110, effects: 1, defend: 4 },
    normal: { name: "Normal", speed: 0.9, react: 0.25, think: 0.3, attackAt: 85, effects: 3, defend: 8 },
    hard: { name: "Hard", speed: 1, react: 0.08, think: 0.2, attackAt: 50, effects: 5, defend: 8 },
  };

  /* ---------------------------------------------------------------- */
  /* Small helpers                                                     */
  /* ---------------------------------------------------------------- */

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const idx = (x, y) => y * SIZE + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
  const tileAt = (m, x, y) => (inside(x, y) ? m.tiles[idx(x, y)] : T.VOID);
  const isFloor = (t) => t === T.GRASS || t === T.PLANK || t === T.SPAWNER;
  const isSolid = (t) => t === T.WOOL || t === T.WOOD || t === T.STONE || t === T.BED || t === T.SHOP_BLOCKS || t === T.SHOP_EFFECTS;
  const tileOf = (p) => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
  const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  function stats(p) {
    const c = charById(p.char).mods;
    const e = p.effects;
    return {
      speed: SPEED * (c.speed || 1) * (e.speed ? 1.25 : 1) * (p.botSpeed || 1),
      damage: 2 * (c.damage || 1) * (e.strength ? 1.5 : 1),
      taken: e.tough ? 0.6 : 1,
      breaker: (c.breaker || 1) * (e.breaker ? 2 : 1),
      maxHp: PLAYER_HP + (c.hp || 0) + (e.health ? 5 : 0),
      gold: c.gold || 1,
      knock: KNOCKBACK * (e.strength ? 1.2 : 1),
    };
  }

  /** The tile straight in front of a player (up, down, left or right). */
  function facingTile(p) {
    const t = tileOf(p);
    if (Math.abs(p.fx) >= Math.abs(p.fy)) return { x: t.x + Math.sign(p.fx || 1), y: t.y };
    return { x: t.x, y: t.y + Math.sign(p.fy) };
  }

  function say(m, text, kind) {
    m.msgs.push({ id: m.nextMsgId++, t: m.t, text, kind: kind || "info" });
    if (m.msgs.length > 12) m.msgs.shift();
  }

  /* ---------------------------------------------------------------- */
  /* A new match                                                       */
  /* ---------------------------------------------------------------- */

  function setTile(m, x, y, t, owner) {
    const i = idx(x, y);
    m.tiles[i] = t;
    m.owner[i] = owner === undefined ? -1 : owner;
  }
  function island(m, cx, cy, r, owner) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) setTile(m, x, y, T.GRASS, owner);
  }
  function addPile(m, x, y, team, ironEvery, goldEvery) {
    setTile(m, x, y, T.SPAWNER, team);
    m.piles.push({ x, y, team, iron: 0, gold: 0, ironEvery, goldEvery, ironAcc: 0, goldAcc: 0, ironCap: 40, goldCap: 15 });
  }

  function newMatch(opts) {
    opts = opts || {};
    const seed = Number.isFinite(opts.seed) ? opts.seed : Math.floor(Math.random() * 1e9);
    const r = rng(seed);
    const difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : "normal";
    const human = charById(opts.character) ? opts.character : "bear";
    const n = SIZE * SIZE;
    const m = {
      seed,
      r,
      t: 0,
      over: false,
      result: null,
      difficulty,
      phase: 0,
      tiles: new Array(n).fill(T.VOID),
      hp: new Array(n).fill(0),
      owner: new Array(n).fill(-1),
      under: new Array(n).fill(T.VOID),
      teams: [],
      players: [],
      piles: [],
      msgs: [],
      fx: [],
      nextMsgId: 1,
    };

    BASES.forEach((b, ti) => {
      island(m, b.cx, b.cy, 3, ti);
      const dx = Math.sign(CENTER - b.cx);
      const dy = Math.sign(CENTER - b.cy);
      setTile(m, b.cx, b.cy, T.BED, ti);
      m.hp[idx(b.cx, b.cy)] = BED_HP;
      addPile(m, b.cx - 2 * dx, b.cy - 2 * dy, ti, 1, 5);
      setTile(m, b.cx - 3 * dx, b.cy - dy, T.SHOP_BLOCKS, ti);
      setTile(m, b.cx - dx, b.cy - 3 * dy, T.SHOP_EFFECTS, ti);
      m.teams.push({
        ...TEAMS[ti],
        idx: ti,
        bed: true,
        bedX: b.cx,
        bedY: b.cy,
        spawnX: b.cx - 2 * dx,
        spawnY: b.cy,
        shops: { blocks: { x: b.cx - 3 * dx, y: b.cy - dy }, effects: { x: b.cx - dx, y: b.cy - 3 * dy } },
        kills: 0,
        beds: 0,
        out: false,
      });
    });
    for (const s of SIDE_ISLANDS) {
      island(m, s.cx, s.cy, 1, -1);
      addPile(m, s.cx, s.cy, -1, 2, 0);
    }
    island(m, CENTER, CENTER, 2, -1);
    addPile(m, CENTER, CENTER, -1, 0, 2.5);

    for (let ti = 0; ti < 4; ti++) {
      const team = m.teams[ti];
      const ch = ti === 0 ? human : CHARACTERS[Math.floor(r() * CHARACTERS.length)].id;
      const mods = charById(ch).mods;
      const bot = ti !== 0 || !!opts.autopilot;
      const p = {
        idx: ti,
        team: ti,
        char: ch,
        name: ti === 0 ? "You" : `${team.name} ${charById(ch).name}`,
        x: team.spawnX + 0.5,
        y: team.spawnY + 0.5,
        fx: Math.sign(CENTER - team.bedX),
        fy: 0,
        vx: 0,
        vy: 0,
        hp: 0,
        iron: 0,
        gold: 0,
        blocks: { plank: mods.planks || 0, wool: mods.wool || 0, wood: 0, stone: 0 },
        sel: "wool",
        effects: {},
        cd: 0,
        pcd: 0,
        dead: false,
        out: false,
        respawn: 0,
        lastHit: null,
        bot,
        botSpeed: ti === 0 ? 1 : DIFFICULTY[difficulty].speed,
        ai: newAi(),
      };
      p.hp = stats(p).maxHp;
      m.players.push(p);
    }
    say(m, "🛏️ Guard your bed! Break the other beds to win.", "event");
    return m;
  }

  /* ---------------------------------------------------------------- */
  /* Moving                                                            */
  /* ---------------------------------------------------------------- */

  function boxHits(m, x, y, r, pred) {
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++)
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) if (pred(tileAt(m, tx, ty))) return true;
    return false;
  }
  const isVoid = (t) => t === T.VOID;

  /** Walking never steps off an edge by itself; only a knock can push you off. */
  function tryMove(m, p, nx, ny, walking) {
    if (boxHits(m, nx, ny, RADIUS, isSolid)) return false;
    if (walking) {
      if (!isFloor(tileAt(m, Math.floor(nx), Math.floor(ny)))) return false;
      if (boxHits(m, nx, ny, 0.22, isVoid) && !boxHits(m, p.x, p.y, 0.22, isVoid)) return false;
    }
    p.x = nx;
    p.y = ny;
    return true;
  }

  function movePlayer(m, p, dt, mx, my) {
    const len = Math.hypot(mx, my);
    if (len > 0.05) {
      const k = Math.min(1, len) / len;
      const step = stats(p).speed * dt * k;
      tryMove(m, p, p.x + mx * step, p.y, true);
      tryMove(m, p, p.x, p.y + my * step, true);
      if (len > 0.3) {
        p.fx = mx / len;
        p.fy = my / len;
      }
    }
    if (p.vx || p.vy) {
      if (!tryMove(m, p, p.x + p.vx * dt, p.y, false)) p.vx = 0;
      if (!tryMove(m, p, p.x, p.y + p.vy * dt, false)) p.vy = 0;
      const decay = Math.exp(-7 * dt);
      p.vx *= decay;
      p.vy *= decay;
      if (Math.hypot(p.vx, p.vy) < 0.2) p.vx = p.vy = 0;
    }
    if (tileAt(m, Math.floor(p.x), Math.floor(p.y)) === T.VOID) kill(m, p, "fell");
  }

  /* ---------------------------------------------------------------- */
  /* Hitting, placing, buying                                          */
  /* ---------------------------------------------------------------- */

  function doHit(m, p) {
    if (p.cd > 0) return false;
    p.cd = HIT_COOLDOWN;
    const s = stats(p);
    let best = null;
    let bd = Infinity;
    for (const q of m.players) {
      if (q === p || q.dead || q.out || q.team === p.team) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < HIT_RANGE && (d < 0.4 || (dx * p.fx + dy * p.fy) / d > 0.2) && d < bd) {
        best = q;
        bd = d;
      }
    }
    if (best) {
      const dx = (best.x - p.x) / (bd || 1);
      const dy = (best.y - p.y) / (bd || 1);
      best.hp -= s.damage * stats(best).taken;
      best.vx += dx * s.knock;
      best.vy += dy * s.knock;
      best.lastHit = { by: p.idx, t: m.t };
      m.fx.push({ kind: "hit", x: best.x, y: best.y, t: m.t });
      if (best.hp <= 0) kill(m, best, "hit", p);
      return true;
    }
    const f = facingTile(p);
    const t = tileAt(m, f.x, f.y);
    const i = idx(f.x, f.y);
    if (TILE_WALL[t]) {
      m.hp[i] -= s.breaker;
      m.fx.push({ kind: "chip", x: f.x + 0.5, y: f.y + 0.5, t: m.t });
      if (m.hp[i] <= 0) {
        m.tiles[i] = m.under[i] || T.GRASS;
        m.hp[i] = 0;
      }
      return true;
    }
    if (t === T.BED && m.owner[i] !== p.team) {
      m.hp[i] -= 1;
      m.fx.push({ kind: "chip", x: f.x + 0.5, y: f.y + 0.5, t: m.t });
      if (m.hp[i] <= 0) breakBed(m, m.owner[i], p);
      return true;
    }
    return true;
  }

  function playerOnTile(m, x, y) {
    return m.players.some((q) => !q.dead && !q.out && q.x + RADIUS > x && q.x - RADIUS < x + 1 && q.y + RADIUS > y && q.y - RADIUS < y + 1);
  }
  function isSpawnTile(m, x, y) {
    return m.teams.some((t) => t.spawnX === x && t.spawnY === y);
  }

  /** Facing the sky: lay a plank. Facing ground: put up a wall. */
  function doPlace(m, p) {
    if (p.pcd > 0) return { ok: false };
    const f = facingTile(p);
    if (!inside(f.x, f.y)) return { ok: false };
    const t = tileAt(m, f.x, f.y);
    const i = idx(f.x, f.y);
    if (t === T.VOID) {
      if (p.blocks.plank <= 0) return { ok: false, reason: "No planks! Buy some from the Brick Badger 🦡." };
      p.pcd = PLACE_COOLDOWN;
      p.blocks.plank--;
      m.tiles[i] = T.PLANK;
      m.owner[i] = p.team;
      return { ok: true, placed: "plank" };
    }
    if (t === T.GRASS || t === T.PLANK) {
      const kind = p.blocks[p.sel] > 0 ? p.sel : WALL_ORDER.find((k) => p.blocks[k] > 0);
      if (!kind) return { ok: false, reason: "No walls! Buy some from the Brick Badger 🦡." };
      if (playerOnTile(m, f.x, f.y) || isSpawnTile(m, f.x, f.y)) return { ok: false, reason: "Can't build there." };
      p.pcd = PLACE_COOLDOWN;
      p.blocks[kind]--;
      m.under[i] = t;
      m.tiles[i] = WALLS[kind].tile;
      m.hp[i] = WALLS[kind].hp;
      m.owner[i] = p.team;
      return { ok: true, placed: kind };
    }
    return { ok: false };
  }

  function cycleWall(p) {
    const at = WALL_ORDER.indexOf(p.sel);
    p.sel = WALL_ORDER[(at + 1) % WALL_ORDER.length];
    return p.sel;
  }

  /** Which merchant (if any) a player is standing next to. */
  function nearShop(m, p) {
    if (p.dead || p.out) return null;
    for (const team of m.teams)
      for (const kind of ["blocks", "effects"]) {
        const s = team.shops[kind];
        if (Math.hypot(p.x - (s.x + 0.5), p.y - (s.y + 0.5)) <= 1.4) return kind;
      }
    return null;
  }

  function canAfford(p, cost) {
    return p.iron >= (cost.iron || 0) && p.gold >= (cost.gold || 0);
  }

  function buy(m, pi, id) {
    const p = m.players[pi];
    const shop = nearShop(m, p);
    if (!shop) return { ok: false, reason: "Walk up to a merchant first." };
    const item = SHOPS[shop].find((x) => x.id === id);
    if (!item) return { ok: false, reason: "That merchant doesn't sell that." };
    if (shop === "effects" && p.effects[id]) return { ok: false, reason: "You already have it." };
    if (!canAfford(p, item.cost)) return { ok: false, reason: "Not enough!" };
    p.iron -= item.cost.iron || 0;
    p.gold -= item.cost.gold || 0;
    if (shop === "blocks") {
      p.blocks[id] += item.gives;
      if (id !== "plank") p.sel = id;
    } else {
      const before = stats(p).maxHp;
      p.effects[id] = true;
      p.hp += stats(p).maxHp - before;
    }
    return { ok: true, item };
  }

  /* ---------------------------------------------------------------- */
  /* Beds, knock-outs and the end                                      */
  /* ---------------------------------------------------------------- */

  function breakBed(m, ti, by) {
    const team = m.teams[ti];
    if (!team.bed) return;
    team.bed = false;
    const i = idx(team.bedX, team.bedY);
    m.tiles[i] = T.GRASS;
    m.hp[i] = 0;
    m.fx.push({ kind: "bed", x: team.bedX + 0.5, y: team.bedY + 0.5, t: m.t });
    if (by) {
      m.teams[by.team].beds++;
      say(m, by.idx === 0 ? `🛏️💥 You broke ${team.name}'s bed!` : ti === 0 ? `🛏️💥 ${by.name} broke YOUR bed! No more coming back!` : `🛏️💥 ${by.name} broke ${team.name}'s bed!`, ti === 0 ? "bad" : by.idx === 0 ? "good" : "info");
    }
  }

  function kill(m, p, how, killer) {
    if (p.dead || p.out) return;
    p.dead = true;
    p.hp = 0;
    p.vx = p.vy = 0;
    if (!killer && p.lastHit && m.t - p.lastHit.t < 6) killer = m.players[p.lastHit.by];
    if (killer && killer !== p) {
      killer.iron += p.iron;
      killer.gold += p.gold;
      m.teams[killer.team].kills++;
    }
    p.iron = 0;
    p.gold = 0;
    const team = m.teams[p.team];
    const verb = how === "fell" ? "knocked" : "beat";
    const what = how === "fell" && !killer ? `${p.idx === 0 ? "You" : p.name} fell off the island` : killer ? `${killer.idx === 0 ? "You" : killer.name} ${verb} ${p.idx === 0 ? "you" : p.name}${how === "fell" ? " off the island" : ""}` : `${p.name} is down`;
    if (team.bed) {
      p.respawn = RESPAWN_SECONDS;
      say(m, `💫 ${what}!`, p.idx === 0 ? "bad" : killer && killer.idx === 0 ? "good" : "info");
    } else {
      p.out = true;
      team.out = true;
      say(m, `☠️ ${what}! ${p.idx === 0 ? "You're" : team.name + " is"} out!`, p.idx === 0 ? "bad" : killer && killer.idx === 0 ? "good" : "info");
      checkEnd(m);
    }
  }

  function respawn(m, p) {
    const team = m.teams[p.team];
    p.dead = false;
    p.x = team.spawnX + 0.5;
    p.y = team.spawnY + 0.5;
    p.vx = p.vy = 0;
    p.hp = stats(p).maxHp;
    p.lastHit = null;
    p.ai = newAi();
  }

  function score(team) {
    return team.kills + team.beds * 2;
  }

  function finish(m, winner) {
    m.over = true;
    const you = m.teams[0];
    const alive = m.teams.filter((t) => !t.out);
    const place = winner === 0 ? 1 : you.out ? alive.length + 1 : 1 + alive.filter((t) => t.idx !== 0 && rankKey(t) > rankKey(you)).length;
    m.result = {
      won: winner === 0,
      place,
      winner,
      winnerName: m.teams[winner] ? m.teams[winner].name : "",
      kills: you.kills,
      beds: you.beds,
      seconds: Math.round(m.t),
    };
  }
  const rankKey = (t) => score(t) * 1000 + (t.idx === 0 ? 0.5 : 0);

  function checkEnd(m) {
    if (m.over) return;
    const alive = m.teams.filter((t) => !t.out);
    if (m.teams[0].out) {
      // The rest keep playing in theory; for you the match is over.
      const best = alive.slice().sort((a, b) => rankKey(b) - rankKey(a))[0];
      finish(m, best ? best.idx : -1);
    } else if (alive.length === 1) finish(m, alive[0].idx);
  }

  function timeUp(m) {
    if (m.over) return;
    const alive = m.teams.filter((t) => !t.out).sort((a, b) => rankKey(b) - rankKey(a));
    say(m, "⏰ Time's up! Most points wins (1 per knock-out, 2 per bed).", "event");
    finish(m, alive[0].idx);
  }

  /* ---------------------------------------------------------------- */
  /* One step of the game                                              */
  /* ---------------------------------------------------------------- */

  /**
   * Moves the match on by dt seconds. input is your controls:
   * { mx, my } joystick (-1..1), hit (held), place / cycle (one tap), buy (item id).
   * Returns what happened to your own taps ({ placed, reason, bought }).
   */
  function step(m, dt, input) {
    const out = {};
    if (m.over) return out;
    m.t += dt;
    if (m.phase < 1 && m.t >= GOLD_RUSH_AT) {
      m.phase = 1;
      say(m, "💰 Gold rush! Spawners are twice as fast.", "event");
    }
    if (m.phase < 2 && m.t >= BED_COLLAPSE_AT) {
      m.phase = 2;
      for (const team of m.teams) breakBed(m, team.idx, null);
      say(m, "💥 All the beds collapsed! Nobody comes back now.", "event");
    }

    const rate = m.phase >= 1 ? 2 : 1;
    for (const pile of m.piles) {
      if (pile.ironEvery) {
        pile.ironAcc += dt * rate;
        while (pile.ironAcc >= pile.ironEvery) {
          pile.ironAcc -= pile.ironEvery;
          pile.iron = Math.min(pile.ironCap, pile.iron + 1);
        }
      }
      if (pile.goldEvery) {
        pile.goldAcc += dt * rate;
        while (pile.goldAcc >= pile.goldEvery) {
          pile.goldAcc -= pile.goldEvery;
          pile.gold = Math.min(pile.goldCap, pile.gold + 1);
        }
      }
    }

    for (const p of m.players) {
      if (p.out) continue;
      p.cd = Math.max(0, p.cd - dt);
      p.pcd = Math.max(0, p.pcd - dt);
      if (p.dead) {
        p.respawn -= dt;
        if (p.respawn <= 0) respawn(m, p);
        continue;
      }
      const a = p.bot ? botThink(m, p, dt) : p.idx === 0 ? input || {} : {};
      if (a.cycle) cycleWall(p);
      movePlayer(m, p, dt, a.mx || 0, a.my || 0);
      if (p.dead) continue;
      if (a.hit) doHit(m, p);
      if (a.place) {
        const r = doPlace(m, p);
        if (p.idx === 0) Object.assign(out, r.ok ? { placed: r.placed } : { reason: r.reason });
      }
      if (a.buy) {
        const r = buy(m, p.idx, a.buy);
        if (p.idx === 0) Object.assign(out, r.ok ? { bought: r.item } : { reason: r.reason });
      }
      for (const pile of m.piles) {
        if ((pile.iron || pile.gold) && Math.hypot(p.x - pile.x - 0.5, p.y - pile.y - 0.5) < 0.85) {
          p.iron += pile.iron;
          p.gold += pile.gold * stats(p).gold;
          pile.iron = 0;
          pile.gold = 0;
        }
      }
      if (m.over) break;
    }
    if (m.fx.length) m.fx = m.fx.filter((f) => m.t - f.t < 0.6);
    if (!m.over && m.t >= MATCH_SECONDS) timeUp(m);
    return out;
  }

  /* ---------------------------------------------------------------- */
  /* Finding a way (for the computer players)                          */
  /* ---------------------------------------------------------------- */

  /**
   * Cheapest way from (sx, sy) to a tile where goal(x, y) is true.
   * opts.voidCost: cost of bridging one sky tile (Infinity = walk only).
   * opts.walls: true to break through walls on the way.
   * Returns { path: [{x, y}, ...] (next tile first), cost } or null.
   */
  function findPath(m, sx, sy, goal, opts) {
    opts = opts || {};
    const voidCost = opts.voidCost === undefined ? Infinity : opts.voidCost;
    const n = SIZE * SIZE;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const heap = [];
    const push = (c, i) => {
      heap.push([c, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const up = (k - 1) >> 1;
        if (heap[up][0] <= heap[k][0]) break;
        [heap[up], heap[k]] = [heap[k], heap[up]];
        k = up;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let s = k;
          if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
          if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
          if (s === k) break;
          [heap[s], heap[k]] = [heap[k], heap[s]];
          k = s;
        }
      }
      return top;
    };
    if (!inside(sx, sy)) return null;
    const start = idx(sx, sy);
    dist[start] = 0;
    push(0, start);
    while (heap.length) {
      const [c, i] = pop();
      if (c > dist[i]) continue;
      const x = i % SIZE;
      const y = (i / SIZE) | 0;
      if (goal(x, y)) {
        const path = [];
        for (let k = i; k !== start; k = prev[k]) path.push({ x: k % SIZE, y: (k / SIZE) | 0 });
        return { path: path.reverse(), cost: c };
      }
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inside(nx, ny)) continue;
        const j = idx(nx, ny);
        const t = m.tiles[j];
        let stepCost;
        if (goal(nx, ny)) stepCost = 1;
        else if (isFloor(t)) stepCost = 1;
        else if (t === T.VOID) stepCost = voidCost;
        else if (TILE_WALL[t] && opts.walls) stepCost = 1 + m.hp[j] * 1.5;
        else stepCost = Infinity;
        if (stepCost === Infinity) continue;
        const nc = c + stepCost;
        if (nc < dist[j]) {
          dist[j] = nc;
          prev[j] = i;
          push(nc, j);
        }
      }
    }
    return null;
  }

  /* ---------------------------------------------------------------- */
  /* The computer players' brains                                      */
  /* ---------------------------------------------------------------- */

  function newAi() {
    return { think: 0, goal: null, path: null, pathAge: 99, react: 0, defenseDone: false, defenseAt: 0, attackRe: 0, stuckT: 0, lx: 0, ly: 0 };
  }
  const diffOf = (m, p) => (p.idx === 0 ? DIFFICULTY.normal : DIFFICULTY[m.difficulty]);

  function botThink(m, p, dt) {
    const ai = p.ai;
    const d = diffOf(m, p);
    ai.think -= dt;
    ai.react -= dt;
    ai.attackRe -= dt;
    ai.pathAge += dt;
    ai.stuckT += dt;
    if (Math.hypot(p.x - ai.lx, p.y - ai.ly) > 0.3) {
      ai.lx = p.x;
      ai.ly = p.y;
      ai.stuckT = 0;
    }
    if (ai.stuckT > 5) {
      ai.stuckT = 0;
      ai.goal = null;
      ai.path = null;
    }
    if (ai.think <= 0 || !ai.goal) {
      ai.think = d.think;
      decide(m, p, d);
    }
    return act(m, p, d);
  }

  function setGoal(ai, goal) {
    const same = ai.goal && goal && ai.goal.kind === goal.kind && ai.goal.key === goal.key;
    if (!same) {
      ai.path = null;
      ai.pathAge = 99;
    }
    ai.goal = goal;
  }

  function nearestFoe(m, p, range) {
    const from = tileOf(p);
    let best = null;
    let bd = range;
    for (const q of m.players) {
      if (q.team === p.team || q.dead || q.out) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d >= bd) continue;
      const qt = tileOf(q);
      const found = findPath(m, from.x, from.y, (x, y) => x === qt.x && y === qt.y, {});
      if (found && found.path.length <= 10) {
        best = q;
        bd = d;
      }
    }
    return best;
  }

  function wallCount(p) {
    return p.blocks.wool + p.blocks.wood + p.blocks.stone;
  }

  function nextBuy(m, p, d) {
    const team = m.teams[p.team];
    if (team.bed && !p.ai.defenseDone && wallCount(p) < d.defend && p.iron >= 6) return "wool";
    if (m.t >= d.attackAt - 25 && p.blocks.plank < 12 && p.iron >= 4) return "plank";
    if (Object.keys(p.effects).length < d.effects) {
      for (const e of EFFECT_ITEMS) {
        if (p.effects[e.id]) continue;
        return p.gold >= e.cost.gold ? e.id : null;
      }
    }
    return null;
  }
  const shopOf = (id) => (BLOCK_ITEMS.some((b) => b.id === id) ? "blocks" : "effects");

  function ringTiles(m, team, d) {
    const out = [];
    for (let y = team.bedY - 1; y <= team.bedY + 1; y++)
      for (let x = team.bedX - 1; x <= team.bedX + 1; x++) if (x !== team.bedX || y !== team.bedY) out.push({ x, y });
    out.sort((a, b) => Math.hypot(a.x - CENTER, a.y - CENTER) - Math.hypot(b.x - CENTER, b.y - CENTER));
    return out.slice(0, d.defend);
  }

  function defenseJob(m, p, d) {
    const team = m.teams[p.team];
    const inRing = (x, y) => Math.abs(x - team.bedX) <= 1 && Math.abs(y - team.bedY) <= 1;
    const from = tileOf(p);
    for (const tt of ringTiles(m, team, d.defend)) {
      const t = tileAt(m, tt.x, tt.y);
      if (t !== T.GRASS && t !== T.PLANK) continue;
      if (playerOnTile(m, tt.x, tt.y) && !(from.x === tt.x && from.y === tt.y)) continue;
      const stands = DIRS.map(([dx, dy]) => ({ x: tt.x + dx, y: tt.y + dy })).filter((s) => isFloor(tileAt(m, s.x, s.y)) && !inRing(s.x, s.y));
      if (!stands.length) continue;
      const found = findPath(m, from.x, from.y, (x, y) => stands.some((s) => s.x === x && s.y === y), {});
      if (found) {
        const at = found.path.length ? found.path[found.path.length - 1] : from;
        return { tx: tt.x, ty: tt.y, sx: at.x, sy: at.y };
      }
    }
    return null;
  }

  function pickTarget(m, p) {
    const ai = p.ai;
    const g = ai.goal;
    if (g && g.kind === "attack" && ai.attackRe > 0) {
      const team = m.teams[g.team];
      if (g.bed ? team.bed : !m.players[g.team].dead && !m.players[g.team].out) return g;
    }
    ai.attackRe = 2.5;
    const from = tileOf(p);
    let best = null;
    const beds = m.teams.filter((t) => t.idx !== p.team && t.bed);
    for (const team of beds) {
      const found = findPath(m, from.x, from.y, (x, y) => x === team.bedX && y === team.bedY, { voidCost: 3, walls: true });
      // A little randomness, so the computer teams don't all pick the same bed.
      const cost = found ? found.cost + m.r() * 6 : Infinity;
      if (found && (!best || cost < best.cost)) best = { kind: "attack", key: `bed${team.idx}`, team: team.idx, bed: true, cost };
    }
    if (!best) {
      for (const q of m.players) {
        if (q.team === p.team || q.dead || q.out) continue;
        const qt = tileOf(q);
        const found = findPath(m, from.x, from.y, (x, y) => x === qt.x && y === qt.y, { voidCost: 3, walls: true });
        if (found && (!best || found.cost < best.cost)) best = { kind: "attack", key: `p${q.idx}`, team: q.team, bed: false, cost: found.cost };
      }
    }
    return best;
  }

  function decide(m, p, d) {
    const ai = p.ai;
    const team = m.teams[p.team];
    const foe = nearestFoe(m, p, team.bed ? 5.5 : 7);
    if (foe) return setGoal(ai, { kind: "fight", key: `f${foe.idx}`, who: foe.idx });

    const want = nextBuy(m, p, d);
    if (want) {
      const shop = shopOf(want);
      if (nearShop(m, p) === shop) {
        buy(m, p.idx, want);
        ai.think = 0.1;
        return;
      }
      return setGoal(ai, { kind: "shop", key: shop, shop });
    }

    if (ai.defenseDone && m.t - ai.defenseAt > 25) ai.defenseDone = false;
    if (team.bed && !ai.defenseDone && wallCount(p) > 0) {
      const job = defenseJob(m, p, d);
      if (job) return setGoal(ai, { kind: "build", key: `${job.tx},${job.ty}`, ...job });
      ai.defenseDone = true;
      ai.defenseAt = m.t;
    }

    if (m.t >= d.attackAt) {
      const target = pickTarget(m, p);
      if (target && (p.blocks.plank > 0 || target.cost < 40)) return setGoal(ai, target);
    }
    setGoal(ai, { kind: "gather", key: "home" });
  }

  function goalTest(m, p, g) {
    const team = m.teams[p.team];
    if (g.kind === "gather") {
      const pile = m.piles.find((x) => x.team === p.team);
      return (x, y) => x === pile.x && y === pile.y;
    }
    if (g.kind === "shop") {
      const s = team.shops[g.shop];
      return (x, y) => Math.abs(x - s.x) + Math.abs(y - s.y) === 1 && isFloor(tileAt(m, x, y));
    }
    if (g.kind === "build") return (x, y) => x === g.sx && y === g.sy;
    if (g.kind === "attack" && g.bed) {
      const t = m.teams[g.team];
      return (x, y) => x === t.bedX && y === t.bedY;
    }
    const q = m.players[g.kind === "fight" ? g.who : g.team];
    const qt = tileOf(q);
    return (x, y) => x === qt.x && y === qt.y;
  }

  function act(m, p, d) {
    const ai = p.ai;
    const g = ai.goal;
    const out = { mx: 0, my: 0 };
    if (!g) return out;

    if (g.kind === "fight" || (g.kind === "attack" && !g.bed)) {
      const q = m.players[g.kind === "fight" ? g.who : g.team];
      if (!q || q.dead || q.out) {
        ai.goal = null;
        return out;
      }
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.95) {
        if (dist > 0.01) {
          p.fx = dx / dist;
          p.fy = dy / dist;
        }
        if (p.cd <= 0 && ai.react <= 0) {
          out.hit = true;
          ai.react = d.react * (0.5 + m.r());
        }
        return out;
      }
    }

    const opts = g.kind === "attack" ? { voidCost: 3, walls: true } : {};
    const refresh = g.kind === "fight" ? 0.4 : g.kind === "attack" ? 1.5 : 3;
    if (!ai.path || ai.pathAge > refresh) {
      const from = tileOf(p);
      const found = findPath(m, from.x, from.y, goalTest(m, p, g), opts);
      ai.pathAge = 0;
      if (!found) {
        ai.goal = null;
        ai.think = 0.5;
        return out;
      }
      ai.path = found.path;
    }
    const arrived = walkPath(m, p, out);
    if (!arrived) return out;

    if (g.kind === "fight") {
      const q = m.players[g.who];
      out.mx = q.x - p.x;
      out.my = q.y - p.y;
    } else if (g.kind === "shop") {
      if (centre(p, out)) ai.think = 0;
    } else if (g.kind === "build") {
      if (!centre(p, out)) return out;
      p.fx = g.tx - Math.floor(p.x);
      p.fy = g.ty - Math.floor(p.y);
      const best = ["stone", "wood", "wool"].find((k) => p.blocks[k] > 0);
      if (best) {
        p.sel = best;
        out.place = true;
      }
      ai.goal = null;
      ai.think = 0.25;
    } else if (g.kind === "attack") {
      ai.path = null;
    }
    return out;
  }

  /** Step to the middle of your tile first (to bridge or break straight). */
  function centre(p, out) {
    const ox = Math.floor(p.x) + 0.5 - p.x;
    const oy = Math.floor(p.y) + 0.5 - p.y;
    const len = Math.hypot(ox, oy);
    if (len <= 0.12) return true;
    const k = Math.min(1, len * 4) / len;
    out.mx = ox * k;
    out.my = oy * k;
    return false;
  }

  /** Follows ai.path; true once there. Bridges sky tiles and breaks walls on the way. */
  function walkPath(m, p, out) {
    const ai = p.ai;
    const cx = Math.floor(p.x);
    const cy = Math.floor(p.y);
    const path = ai.path;
    while (path.length && path[0].x === cx && path[0].y === cy) path.shift();
    if (!path.length) return true;
    const n = path[0];
    const fdx = n.x - cx;
    const fdy = n.y - cy;
    if (Math.abs(fdx) + Math.abs(fdy) !== 1) {
      ai.path = null;
      return false;
    }
    const t = tileAt(m, n.x, n.y);
    if (isFloor(t)) {
      const vx = n.x + 0.5 - p.x;
      const vy = n.y + 0.5 - p.y;
      const len = Math.hypot(vx, vy) || 1;
      out.mx = vx / len;
      out.my = vy / len;
      return false;
    }
    if (!centre(p, out)) return false;
    p.fx = fdx;
    p.fy = fdy;
    if (t === T.VOID) {
      if (p.blocks.plank > 0) out.place = true;
      else {
        ai.goal = null;
        ai.think = 0;
      }
    } else if (TILE_WALL[t] || (t === T.BED && m.owner[idx(n.x, n.y)] !== p.team)) {
      if (p.cd <= 0) out.hit = true;
    } else ai.path = null;
    return false;
  }

  /* ---------------------------------------------------------------- */
  /* Saves and unlocks                                                 */
  /* ---------------------------------------------------------------- */

  function newSave() {
    return { wins: 0, played: 0, character: "bear", difficulty: "normal", winsBy: { easy: 0, normal: 0, hard: 0 }, bestKills: 0 };
  }
  function loadSave(raw) {
    const s = newSave();
    try {
      const o = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!o || typeof o !== "object") return s;
      const num = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
      s.wins = num(o.wins);
      s.played = num(o.played);
      s.bestKills = num(o.bestKills);
      for (const k of Object.keys(s.winsBy)) s.winsBy[k] = num(o.winsBy && o.winsBy[k]);
      if (DIFFICULTY[o.difficulty]) s.difficulty = o.difficulty;
      if (charById(o.character) && isUnlocked(s, o.character)) s.character = o.character;
    } catch {
      /* a broken save starts fresh */
    }
    return s;
  }
  function isUnlocked(save, id) {
    const c = charById(id);
    return !!c && save.wins >= c.wins;
  }
  /** Adds a finished match to the save; also says which characters it unlocked. */
  function recordResult(save, result, difficulty) {
    const next = JSON.parse(JSON.stringify(save));
    next.played++;
    next.bestKills = Math.max(next.bestKills, result.kills || 0);
    if (result.won) {
      next.wins++;
      if (next.winsBy[difficulty] !== undefined) next.winsBy[difficulty]++;
    }
    const unlocked = CHARACTERS.filter((c) => !isUnlocked(save, c.id) && isUnlocked(next, c.id));
    return { save: next, unlocked };
  }
  function nextUnlock(save) {
    return CHARACTERS.find((c) => !isUnlocked(save, c.id)) || null;
  }

  function timeLeft(m) {
    return Math.max(0, MATCH_SECONDS - m.t);
  }
  /** The next thing on the clock, for the top bar. */
  function nextEvent(m) {
    if (m.t < GOLD_RUSH_AT) return { name: "Gold rush", in: GOLD_RUSH_AT - m.t };
    if (m.t < BED_COLLAPSE_AT) return { name: "Beds collapse", in: BED_COLLAPSE_AT - m.t };
    return { name: "Time up", in: timeLeft(m) };
  }

  root.GuardTheBed = {
    SIZE,
    T,
    TEAMS,
    WALLS,
    WALL_ORDER,
    CHARACTERS,
    MERCHANTS,
    BLOCK_ITEMS,
    EFFECT_ITEMS,
    DIFFICULTY,
    MATCH_SECONDS,
    GOLD_RUSH_AT,
    BED_COLLAPSE_AT,
    BED_HP,
    charById,
    newMatch,
    step,
    stats,
    facingTile,
    nearShop,
    canAfford,
    buy,
    findPath,
    tileAt,
    isFloor,
    timeLeft,
    nextEvent,
    newSave,
    loadSave,
    isUnlocked,
    recordResult,
    nextUnlock,
  };
  if (typeof module !== "undefined") module.exports = root.GuardTheBed;
})(typeof window !== "undefined" ? window : globalThis);
