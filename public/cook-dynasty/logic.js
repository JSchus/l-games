/* Cook Dynasty: game rules (no page code), by L.
 *
 * Run a little restaurant through the lunch rush. Animal customers sit at
 * the counter and order. Grill patties (don't let them burn!), build the
 * burgers, fry, pour and serve. If an order takes more than 5 minutes on
 * the restaurant clock, the customer leaves. Coins and tips buy upgrades
 * and new things on the menu. Your best day is your high score.
 *
 * Everything here is pure: game.js shows it and sends the taps.
 * Loaded in the page as window.CookDynasty, and by the tests via module.exports.
 */
(function (root) {
  "use strict";

  /* ---------------------------------------------------------------- */
  /* Clock                                                             */
  /* ---------------------------------------------------------------- */

  const SEC_PER_MIN = 4; // one restaurant minute = 4 real seconds
  const OPEN_HOUR = 12; // lunch rush: 12:00 to 12:45
  const DAY_MINUTES = 45;
  const LAST_ARRIVAL = 41;
  const BASE_PATIENCE = 5; // restaurant minutes
  const TRAY_MAX = 4;
  const SHELF_MAX = 6;
  const BURN_AFTER = 7; // real seconds a cooked patty can wait

  /* ---------------------------------------------------------------- */
  /* Food                                                              */
  /* ---------------------------------------------------------------- */

  const TOPPINGS = [
    { id: "cheese", name: "Cheese", emoji: "🧀" },
    { id: "lettuce", name: "Lettuce", emoji: "🥬" },
    { id: "tomato", name: "Tomato", emoji: "🍅" },
  ];
  const ITEMS = {
    burger: { name: "Burger", emoji: "🍔", price: 5 },
    fries: { name: "Fries", emoji: "🍟", price: 3, station: "fryer" },
    soda: { name: "Soda", emoji: "🥤", price: 2, station: "soda" },
    icecream: { name: "Ice cream", emoji: "🍦", price: 3, instant: true, unlock: "icecream" },
    hotdog: { name: "Hot dog", emoji: "🌭", price: 4, station: "hotdog", unlock: "hotdog" },
    pizza: { name: "Pizza slice", emoji: "🍕", price: 6, station: "oven", unlock: "pizza" },
  };
  const STATIONS = {
    fryer: { name: "Fryer", emoji: "🍟", item: "fries", cook: 5, makes: 2 },
    soda: { name: "Soda machine", emoji: "🥤", item: "soda", cook: 2.5, makes: 1 },
    hotdog: { name: "Hot dog roller", emoji: "🌭", item: "hotdog", cook: 4, makes: 1, unlock: "hotdog" },
    oven: { name: "Pizza oven", emoji: "🍕", item: "pizza", cook: 7, makes: 2, unlock: "pizza" },
  };
  const CUSTOMERS = ["🐶", "🐱", "🐰", "🐻", "🐼", "🐨", "🦊", "🐸", "🐷", "🐮", "🐵", "🦁", "🐯", "🐔", "🐧", "🦉", "🐹", "🦝"];

  /* ---------------------------------------------------------------- */
  /* Upgrades and new menu items                                       */
  /* ---------------------------------------------------------------- */

  const UPGRADES = [
    { id: "grill", name: "Hotter grill", emoji: "🔥", costs: [80, 180, 350], note: "Patties cook faster" },
    { id: "chairs", name: "Comfy chairs", emoji: "🛋️", costs: [120, 280], note: "Customers wait 1 minute longer" },
    { id: "icecream", name: "Ice cream", emoji: "🍦", costs: [100], note: "New on the menu: $3, no cooking", menu: true },
    { id: "slot", name: "Bigger grill", emoji: "🍳", costs: [150, 350], note: "Room for 1 more patty" },
    { id: "fryer", name: "Speedy kitchen", emoji: "⚡", costs: [100, 250], note: "Fries, sodas, hot dogs & pizza cook faster" },
    { id: "hotdog", name: "Hot dogs", emoji: "🌭", costs: [220], note: "New on the menu: $4", menu: true },
    { id: "tips", name: "Tip jar", emoji: "🫙", costs: [200], note: "Bigger tips for fast service" },
    { id: "seat", name: "Extra seat", emoji: "🪑", costs: [300], note: "Room for 1 more customer" },
    { id: "pizza", name: "Pizza oven", emoji: "🍕", costs: [400], note: "New on the menu: $6 a slice", menu: true },
  ];
  const upgradeById = (id) => UPGRADES.find((u) => u.id === id);

  /* ---------------------------------------------------------------- */
  /* Helpers                                                           */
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
  const level = (save, id) => (save.up && save.up[id]) || 0;
  const sortTops = (tops) => TOPPINGS.map((t) => t.id).filter((id) => tops.includes(id));
  /** Two burgers are the same order if they have the same toppings. */
  const keyOf = (item) => (item.kind === "burger" ? `burger:${sortTops(item.top).join("+")}` : item.kind);
  const priceOf = (item) => ITEMS[item.kind].price + (item.kind === "burger" ? item.top.length : 0);
  const say = (d, text, kind) => {
    d.msgs.push({ id: d.nextMsg++, text, kind: kind || "info" });
    if (d.msgs.length > 10) d.msgs.shift();
  };

  /** How a day plays, from the upgrades you own. */
  function statsFor(save) {
    return {
      grillCook: 5 * [1, 0.8, 0.65, 0.5][level(save, "grill")],
      grillSlots: 2 + level(save, "slot"),
      kitchen: [1, 0.8, 0.6][level(save, "fryer")],
      patience: BASE_PATIENCE + level(save, "chairs"),
      tipRate: level(save, "tips") ? 0.8 : 0.5,
      seats: 3 + level(save, "seat"),
    };
  }
  function menuFor(save) {
    return Object.keys(ITEMS).filter((k) => !ITEMS[k].unlock || level(save, ITEMS[k].unlock) > 0);
  }
  /** Coins to earn in a day to pass it. */
  const goalFor = (day) => 50 + (day - 1) * 15;
  const gapFor = (day) => Math.max(1.3, 3 - 0.2 * (day - 1));

  /* ---------------------------------------------------------------- */
  /* A new day                                                         */
  /* ---------------------------------------------------------------- */

  function newDay(save, day, seed) {
    save = save || newSave();
    day = Math.max(1, Math.floor(day || 1));
    const s = Number.isFinite(seed) ? seed : Math.floor(Math.random() * 1e9);
    const stats = statsFor(save);
    const menu = menuFor(save);
    const stations = {};
    for (const [id, st] of Object.entries(STATIONS)) if (!st.unlock || menu.includes(st.item)) stations[id] = { busy: false, t: 0 };
    const shelf = {};
    for (const id of Object.keys(stations)) shelf[STATIONS[id].item] = 0;
    return {
      day,
      seed: s,
      r: rng(s),
      t: 0,
      min: 0,
      over: false,
      result: null,
      goal: goalFor(day),
      stats,
      menu,
      seats: new Array(stats.seats).fill(null),
      nextArrival: 0.3,
      grill: new Array(stats.grillSlots).fill(null).map(() => ({ state: "empty", t: 0 })),
      board: null,
      tray: [],
      shelf,
      stations,
      earned: 0,
      tips: 0,
      served: 0,
      lost: 0,
      wrong: 0,
      msgs: [],
      nextMsg: 1,
      nextCustomer: 1,
    };
  }

  function makeOrder(d) {
    const maxItems = Math.min(4, 1 + Math.floor((d.day + 1) / 2));
    const maxTops = Math.min(3, Math.floor((d.day + 1) / 2));
    const n = 1 + Math.floor(d.r() * maxItems);
    const order = [];
    for (let i = 0; i < n; i++) {
      const burgers = order.filter((o) => o.kind === "burger").length;
      let kind;
      if (i === 0 && d.r() < 0.7) kind = "burger";
      else {
        const pool = d.menu.filter((k) => k !== "burger" || burgers < 2);
        kind = pool[Math.floor(d.r() * pool.length)];
      }
      if (kind === "burger") {
        const count = Math.floor(d.r() * (maxTops + 1));
        const tops = TOPPINGS.map((t) => t.id).sort(() => d.r() - 0.5).slice(0, count);
        order.push({ kind, top: sortTops(tops) });
      } else order.push({ kind });
    }
    return order;
  }

  /* ---------------------------------------------------------------- */
  /* Time passing                                                      */
  /* ---------------------------------------------------------------- */

  function step(d, dt) {
    if (d.over) return d;
    d.t += dt;
    d.min += dt / SEC_PER_MIN;

    for (const slot of d.grill) {
      if (slot.state === "cooking") {
        slot.t += dt;
        if (slot.t >= d.stats.grillCook) {
          slot.state = "cooked";
          slot.t = 0;
        }
      } else if (slot.state === "cooked") {
        slot.t += dt;
        if (slot.t >= BURN_AFTER) {
          slot.state = "burnt";
          slot.t = 0;
          say(d, "🔥 A patty burned! Tap it to throw it away.", "bad");
        }
      }
    }
    for (const [id, st] of Object.entries(d.stations)) {
      if (!st.busy) continue;
      st.t += dt;
      if (st.t >= cookTime(d, id)) {
        st.busy = false;
        st.t = 0;
        const def = STATIONS[id];
        d.shelf[def.item] = Math.min(SHELF_MAX, d.shelf[def.item] + def.makes);
      }
    }
    d.seats.forEach((c, i) => {
      if (!c) return;
      c.wait += dt / SEC_PER_MIN;
      if (c.wait >= c.patience) {
        d.seats[i] = null;
        d.lost++;
        say(d, `${c.emoji} got tired of waiting and left! 😠`, "bad");
      }
    });
    if (d.min >= d.nextArrival && d.min < LAST_ARRIVAL) {
      const empty = d.seats.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
      if (empty.length) {
        const seat = empty[Math.floor(d.r() * empty.length)];
        d.seats[seat] = {
          id: d.nextCustomer++,
          emoji: CUSTOMERS[Math.floor(d.r() * CUSTOMERS.length)],
          order: makeOrder(d),
          wait: 0,
          patience: d.stats.patience,
        };
        d.nextArrival = d.min + gapFor(d.day) * (0.6 + d.r() * 0.8);
      } else d.nextArrival = d.min + 0.5;
    }
    if (d.min >= DAY_MINUTES) endDay(d);
    return d;
  }

  const cookTime = (d, id) => STATIONS[id].cook * d.stats.kitchen;

  function endDay(d) {
    d.over = true;
    d.seats = d.seats.map(() => null);
    const g = d.goal;
    const stars = d.earned >= g * 2 ? 3 : d.earned >= g * 1.5 ? 2 : d.earned >= g ? 1 : 0;
    d.result = { day: d.day, earned: d.earned, tips: d.tips, served: d.served, lost: d.lost, goal: g, stars, passed: stars > 0 };
    say(d, "🔔 Closing time!", "event");
  }

  /* ---------------------------------------------------------------- */
  /* Your taps                                                         */
  /* ---------------------------------------------------------------- */

  const ok = (msg) => ({ ok: true, msg });
  const no = (msg) => ({ ok: false, msg });

  function grillAdd(d) {
    const slot = d.grill.find((s) => s.state === "empty");
    if (!slot) return no("The grill is full!");
    slot.state = "cooking";
    slot.t = 0;
    return ok();
  }

  function tapGrill(d, i) {
    const slot = d.grill[i];
    if (!slot || slot.state === "empty") return grillAdd(d);
    if (slot.state === "cooking") return no("Still cooking…");
    if (slot.state === "burnt") {
      slot.state = "empty";
      return ok("🗑️ Into the trash.");
    }
    if (!d.board) return no("Put a bun on the board first 🍞");
    if (d.board.patty) return no("This burger already has a patty.");
    d.board.patty = true;
    slot.state = "empty";
    slot.t = 0;
    return ok();
  }

  function bun(d) {
    if (d.board) return no("Finish this burger first (tap ✅ Wrap).");
    d.board = { patty: false, top: [] };
    return ok();
  }

  function topping(d, id) {
    if (!TOPPINGS.some((t) => t.id === id)) return no();
    if (!d.board) return no("Put a bun on the board first 🍞");
    if (d.board.top.includes(id)) return no("It already has that.");
    d.board.top = sortTops([...d.board.top, id]);
    return ok();
  }

  function wrap(d) {
    if (!d.board) return no("Put a bun on the board first 🍞");
    if (!d.board.patty) return no("Add a cooked patty from the grill 🥩");
    if (d.tray.length >= TRAY_MAX) return no("The tray is full! Serve someone first.");
    d.tray.push({ kind: "burger", top: d.board.top.slice() });
    d.board = null;
    return ok();
  }

  function trashBoard(d) {
    if (!d.board) return no();
    d.board = null;
    return ok("🗑️ Burger thrown away.");
  }
  function trashTray(d) {
    if (!d.tray.length) return no();
    d.tray = [];
    return ok("🗑️ Tray emptied.");
  }

  /** Tap a station: take what's ready, or start cooking. */
  function tapStation(d, id) {
    const st = d.stations[id];
    if (!st) return no();
    const item = STATIONS[id].item;
    if (d.shelf[item] > 0) {
      if (d.tray.length >= TRAY_MAX) return no("The tray is full! Serve someone first.");
      d.shelf[item]--;
      d.tray.push({ kind: item });
      return ok();
    }
    if (st.busy) return no("Still cooking…");
    st.busy = true;
    st.t = 0;
    return ok();
  }

  function scoop(d) {
    if (!d.menu.includes("icecream")) return no();
    if (d.tray.length >= TRAY_MAX) return no("The tray is full! Serve someone first.");
    d.tray.push({ kind: "icecream" });
    return ok();
  }

  /** Which tray items (by position) make up this order, or null if something's missing. */
  function matchOrder(tray, order) {
    const used = [];
    for (const want of order) {
      const k = keyOf(want);
      const i = tray.findIndex((it, j) => !used.includes(j) && keyOf(it) === k);
      if (i < 0) return null;
      used.push(i);
    }
    return used;
  }

  function serve(d, seat) {
    const c = d.seats[seat];
    if (!c) return no();
    if (!d.tray.length) return no(`${c.emoji} is waiting for: ${orderText(c.order)}`);
    const used = matchOrder(d.tray, c.order);
    if (!used) {
      d.wrong++;
      return no(`${c.emoji} "That's not all of my order!"`);
    }
    d.tray = d.tray.filter((_, j) => !used.includes(j));
    const pay = c.order.reduce((s, it) => s + priceOf(it), 0);
    const tip = Math.round(pay * d.stats.tipRate * Math.max(0, 1 - c.wait / c.patience));
    d.earned += pay + tip;
    d.tips += tip;
    d.served++;
    d.seats[seat] = null;
    say(d, `${c.emoji} 😋 +$${pay}${tip ? ` and a $${tip} tip!` : ""}`, "good");
    return ok();
  }

  function orderText(order) {
    return order.map((it) => (it.kind === "burger" ? `🍔${it.top.map((t) => TOPPINGS.find((x) => x.id === t).emoji).join("")}` : ITEMS[it.kind].emoji)).join(" ");
  }

  /** One tap, as data: { type, arg }. Used by the page, the autopilot and the tests. */
  function act(d, a) {
    if (d.over || !a) return no();
    switch (a.type) {
      case "grill":
        return a.arg === undefined ? grillAdd(d) : tapGrill(d, a.arg);
      case "bun":
        return bun(d);
      case "top":
        return topping(d, a.arg);
      case "wrap":
        return wrap(d);
      case "trashBoard":
        return trashBoard(d);
      case "trashTray":
        return trashTray(d);
      case "station":
        return tapStation(d, a.arg);
      case "scoop":
        return scoop(d);
      case "serve":
        return serve(d, a.arg);
      default:
        return no();
    }
  }

  /* ---------------------------------------------------------------- */
  /* Autopilot (for tests: a quick cook)                               */
  /* ---------------------------------------------------------------- */

  /** The next sensible tap, or null to wait. */
  function botAction(d) {
    const burnt = d.grill.findIndex((s) => s.state === "burnt");
    if (burnt >= 0) return { type: "grill", arg: burnt };

    const seated = d.seats.map((c, i) => ({ c, i })).filter((x) => x.c);
    for (const { c, i } of seated) if (matchOrder(d.tray, c.order)) return { type: "serve", arg: i };
    if (!seated.length) return null;

    // Everything still needed by anyone, most impatient first.
    seated.sort((a, b) => b.c.wait / b.c.patience - a.c.wait / a.c.patience);
    const left = d.tray.slice();
    const needs = [];
    for (const { c } of seated)
      for (const want of c.order) {
        const k = keyOf(want);
        const j = left.findIndex((it) => keyOf(it) === k);
        if (j >= 0) left.splice(j, 1);
        else needs.push(want);
      }
    if (left.length && d.tray.length >= TRAY_MAX) return { type: "trashTray" };

    const burgersNeeded = needs.filter((w) => w.kind === "burger").length;
    for (const want of needs) {
      if (want.kind === "burger") {
        if (!d.board) return { type: "bun" };
        if (d.board.top.some((t) => !want.top.includes(t))) {
          // This board fits a different burger someone wants? Keep it for them.
          const fitsOther = needs.some((w) => w.kind === "burger" && d.board.top.every((t) => w.top.includes(t)));
          if (!fitsOther) return { type: "trashBoard" };
          continue;
        }
        const missing = want.top.find((t) => !d.board.top.includes(t));
        if (missing) return { type: "top", arg: missing };
        if (!d.board.patty) {
          const cooked = d.grill.findIndex((s) => s.state === "cooked");
          if (cooked >= 0) return { type: "grill", arg: cooked };
          const going = d.grill.filter((s) => s.state === "cooking").length;
          if (going < burgersNeeded && d.grill.some((s) => s.state === "empty")) return { type: "grill" };
          continue;
        }
        if (d.tray.length < TRAY_MAX) return { type: "wrap" };
        continue;
      }
      if (want.kind === "icecream") {
        if (d.tray.length < TRAY_MAX) return { type: "scoop" };
        continue;
      }
      const id = ITEMS[want.kind].station;
      const st = d.stations[id];
      if (d.shelf[want.kind] > 0 && d.tray.length < TRAY_MAX) return { type: "station", arg: id };
      if (!st.busy && d.shelf[want.kind] === 0) return { type: "station", arg: id };
    }
    // Get patties going for burgers that are coming up.
    const going = d.grill.filter((s) => s.state === "cooking" || s.state === "cooked").length;
    if (going < burgersNeeded && d.grill.some((s) => s.state === "empty")) return { type: "grill" };
    return null;
  }

  /* ---------------------------------------------------------------- */
  /* Saves, coins and upgrades                                         */
  /* ---------------------------------------------------------------- */

  function newSave() {
    const up = {};
    for (const u of UPGRADES) up[u.id] = 0;
    return { coins: 0, day: 1, best: 0, stars: {}, served: 0, played: 0, up };
  }

  function loadSave(raw) {
    const s = newSave();
    try {
      const o = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!o || typeof o !== "object") return s;
      const num = (v, min) => (Number.isFinite(v) && v >= min ? Math.floor(v) : min);
      s.coins = num(o.coins, 0);
      s.day = num(o.day, 1);
      s.best = num(o.best, 0);
      s.served = num(o.served, 0);
      s.played = num(o.played, 0);
      if (o.stars && typeof o.stars === "object") for (const [k, v] of Object.entries(o.stars)) if (/^\d+$/.test(k) && [1, 2, 3].includes(v)) s.stars[k] = v;
      for (const u of UPGRADES) s.up[u.id] = Math.min(u.costs.length, num(o.up && o.up[u.id], 0));
    } catch {
      /* a broken save starts fresh */
    }
    return s;
  }

  /** Adds a finished day to the save: coins, stars, best score, next day. */
  function finishDay(save, result) {
    const next = JSON.parse(JSON.stringify(save));
    next.coins += result.earned;
    next.played++;
    next.served += result.served;
    const newBest = result.earned > next.best;
    next.best = Math.max(next.best, result.earned);
    if (result.stars) next.stars[result.day] = Math.max(next.stars[result.day] || 0, result.stars);
    const unlocked = result.passed && result.day >= next.day;
    if (unlocked) next.day = result.day + 1;
    return { save: next, newBest, unlocked };
  }

  function upgradeCost(save, id) {
    const u = upgradeById(id);
    if (!u) return null;
    const lv = level(save, id);
    return lv < u.costs.length ? u.costs[lv] : null;
  }

  function buyUpgrade(save, id) {
    const cost = upgradeCost(save, id);
    if (cost === null) return { ok: false, save, msg: "Already at the top!" };
    if (save.coins < cost) return { ok: false, save, msg: `You need $${cost - save.coins} more.` };
    const next = JSON.parse(JSON.stringify(save));
    next.coins -= cost;
    next.up[id] = level(save, id) + 1;
    return { ok: true, save: next };
  }

  function clockText(d) {
    const m = Math.min(DAY_MINUTES, Math.floor(d.min));
    return `${OPEN_HOUR}:${String(m).padStart(2, "0")}`;
  }

  root.CookDynasty = {
    SEC_PER_MIN,
    DAY_MINUTES,
    BASE_PATIENCE,
    TRAY_MAX,
    BURN_AFTER,
    TOPPINGS,
    ITEMS,
    STATIONS,
    UPGRADES,
    newDay,
    step,
    act,
    botAction,
    matchOrder,
    keyOf,
    priceOf,
    orderText,
    statsFor,
    menuFor,
    goalFor,
    cookTime,
    clockText,
    newSave,
    loadSave,
    finishDay,
    upgradeCost,
    buyUpgrade,
  };
  if (typeof module !== "undefined") module.exports = root.CookDynasty;
})(typeof window !== "undefined" ? window : globalThis);
