import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// The game's rules live in a plain script the browser loads; Node loads the same file.
const C = createRequire(import.meta.url)("../public/cook-dynasty/logic.js");

type Day = ReturnType<typeof C.newDay>;
const run = (d: Day, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.05) C.step(d, 0.05);
};
/** A day with one customer who wants exactly this order. */
const withCustomer = (order: unknown[], save = C.newSave()) => {
  const d = C.newDay(save, 1, 3);
  d.nextArrival = 999;
  d.seats[0] = { id: 1, emoji: "🐶", order, wait: 0, patience: d.stats.patience };
  return d;
};
const cookPatty = (d: Day) => {
  C.act(d, { type: "grill" });
  run(d, d.stats.grillCook + 0.1);
};

describe("Cook Dynasty: the kitchen", () => {
  it("cooks a patty, and burns it if you wait too long", () => {
    const d = withCustomer([{ kind: "fries" }]);
    expect(C.act(d, { type: "grill" }).ok).toBe(true);
    expect(d.grill[0].state).toBe("cooking");
    run(d, d.stats.grillCook + 0.1);
    expect(d.grill[0].state).toBe("cooked");
    run(d, C.BURN_AFTER);
    expect(d.grill[0].state).toBe("burnt");
    expect(C.act(d, { type: "grill", arg: 0 }).msg).toMatch(/trash/);
    expect(d.grill[0].state).toBe("empty");
  });

  it("builds a burger: bun, patty, toppings, wrap", () => {
    const d = withCustomer([{ kind: "burger", top: ["cheese"] }]);
    expect(C.act(d, { type: "wrap" }).msg).toMatch(/bun/);
    cookPatty(d);
    expect(C.act(d, { type: "grill", arg: 0 }).msg).toMatch(/bun/);
    C.act(d, { type: "bun" });
    expect(C.act(d, { type: "wrap" }).msg).toMatch(/patty/);
    C.act(d, { type: "grill", arg: 0 });
    C.act(d, { type: "top", arg: "cheese" });
    expect(C.act(d, { type: "top", arg: "cheese" }).ok).toBe(false);
    expect(C.act(d, { type: "wrap" }).ok).toBe(true);
    expect(d.tray).toEqual([{ kind: "burger", top: ["cheese"] }]);
    expect(d.board).toBeNull();
  });

  it("fries cook in batches of 2 and go on the tray one at a time", () => {
    const d = withCustomer([{ kind: "fries" }]);
    C.act(d, { type: "station", arg: "fryer" });
    expect(C.act(d, { type: "station", arg: "fryer" }).msg).toMatch(/cooking/i);
    run(d, C.cookTime(d, "fryer") + 0.1);
    expect(d.shelf.fries).toBe(2);
    C.act(d, { type: "station", arg: "fryer" });
    expect(d.tray).toEqual([{ kind: "fries" }]);
    expect(d.shelf.fries).toBe(1);
  });

  it("only holds 4 things on the tray", () => {
    const d = withCustomer([{ kind: "soda" }]);
    d.shelf.soda = 6;
    for (let i = 0; i < 4; i++) expect(C.act(d, { type: "station", arg: "soda" }).ok).toBe(true);
    expect(C.act(d, { type: "station", arg: "soda" }).msg).toMatch(/full/);
    C.act(d, { type: "trashTray" });
    expect(d.tray).toEqual([]);
  });
});

describe("Cook Dynasty: customers", () => {
  it("pays for the right order, with a bigger tip when you're fast", () => {
    const d = withCustomer([{ kind: "burger", top: ["lettuce", "cheese"] }, { kind: "soda" }]);
    d.tray = [{ kind: "soda" }, { kind: "burger", top: ["cheese", "lettuce"] }, { kind: "fries" }];
    expect(C.act(d, { type: "serve", arg: 0 }).ok).toBe(true);
    // Burger $5 + 2 toppings + soda $2 = $9, plus a full 50% tip (rounded) = $14.
    expect(d.earned).toBe(14);
    expect(d.served).toBe(1);
    expect(d.seats[0]).toBeNull();
    expect(d.tray).toEqual([{ kind: "fries" }]); // the extra stays on the tray
  });

  it("won't take an order that's missing something, or has the wrong toppings", () => {
    const d = withCustomer([{ kind: "burger", top: ["tomato"] }, { kind: "fries" }]);
    d.tray = [{ kind: "burger", top: ["cheese"] }, { kind: "fries" }];
    expect(C.act(d, { type: "serve", arg: 0 }).ok).toBe(false);
    expect(d.wrong).toBe(1);
    expect(d.earned).toBe(0);
  });

  it("customers leave after 5 restaurant minutes (20 real seconds)", () => {
    expect(C.SEC_PER_MIN * C.BASE_PATIENCE).toBe(20);
    const d = withCustomer([{ kind: "fries" }]);
    run(d, 19.5);
    expect(d.seats[0]).not.toBeNull();
    run(d, 1);
    expect(d.seats[0]).toBeNull();
    expect(d.lost).toBe(1);
  });

  it("comfy chairs make them wait a minute longer", () => {
    const save = C.newSave();
    save.up.chairs = 2;
    expect(C.newDay(save, 1, 1).stats.patience).toBe(7);
  });

  it("orders only use food that's on your menu, and get bigger on later days", () => {
    const save = C.newSave();
    const kinds = new Set<string>();
    let biggest = 0;
    for (let seed = 1; seed < 40; seed++) {
      const d = C.newDay(save, 6, seed);
      run(d, 60);
      for (const c of d.seats) if (c) c.order.forEach((o: { kind: string }) => kinds.add(o.kind));
      for (const c of d.seats) if (c) biggest = Math.max(biggest, c.order.length);
    }
    expect([...kinds].sort()).toEqual(["burger", "fries", "soda"]);
    expect(biggest).toBeGreaterThan(2);
    save.up.icecream = 1;
    expect(C.menuFor(save)).toContain("icecream");
  });
});

describe("Cook Dynasty: days, coins and upgrades", () => {
  const playDay = (save: unknown, day: number, seed: number, every: number) => {
    const d = C.newDay(save, day, seed);
    let wait = 0;
    while (!d.over) {
      C.step(d, 0.05);
      wait += 0.05;
      if (wait >= every) {
        wait = 0;
        const a = C.botAction(d);
        if (a) C.act(d, a);
      }
    }
    return d;
  };

  it("ends at 12:45 with stars for beating the goal", () => {
    const d = playDay(C.newSave(), 1, 1, 0.5);
    expect(C.clockText(d)).toBe("12:45");
    expect(d.result.passed).toBe(true);
    expect(d.result.earned).toBeGreaterThanOrEqual(C.goalFor(1));
    expect(d.result.stars).toBeGreaterThanOrEqual(1);
  });

  it("a careful cook (one tap a second) can beat the first days with no upgrades", () => {
    for (let day = 1; day <= 4; day++) expect(playDay(C.newSave(), day, day, 1).result.passed, `day ${day}`).toBe(true);
  });

  it("a day with no cooking earns nothing and doesn't unlock the next day", () => {
    const d = C.newDay(C.newSave(), 1, 1);
    run(d, C.DAY_MINUTES * C.SEC_PER_MIN + 1);
    expect(d.result).toMatchObject({ earned: 0, passed: false, stars: 0 });
    expect(d.result.lost).toBeGreaterThan(0);
    expect(C.finishDay(C.newSave(), d.result).save.day).toBe(1);
  });

  it("keeps coins, the best day and stars, and unlocks the next day", () => {
    const r = { day: 1, earned: 120, tips: 20, served: 10, lost: 1, goal: 50, stars: 3, passed: true };
    const done = C.finishDay(C.newSave(), r);
    expect(done).toMatchObject({ newBest: true, unlocked: true });
    expect(done.save).toMatchObject({ coins: 120, day: 2, best: 120, served: 10, played: 1, stars: { 1: 3 } });
    // Replaying an old day for more coins doesn't skip ahead.
    const again = C.finishDay(done.save, { ...r, earned: 60, stars: 1 });
    expect(again.save).toMatchObject({ coins: 180, day: 2, best: 120, stars: { 1: 3 } });
  });

  it("upgrades cost coins, step up in price and stop at the max", () => {
    let save = { ...C.newSave(), coins: 1000 };
    expect(C.buyUpgrade(C.newSave(), "grill").msg).toMatch(/more/);
    const paid: number[] = [];
    for (let i = 0; i < 3; i++) {
      paid.push(C.upgradeCost(save, "grill"));
      save = C.buyUpgrade(save, "grill").save;
    }
    expect(paid).toEqual([80, 180, 350]);
    expect(save.coins).toBe(390);
    expect(C.buyUpgrade(save, "grill").ok).toBe(false);
    expect(C.statsFor(save).grillCook).toBeCloseTo(2.5);
  });

  it("reads old or broken saves safely", () => {
    expect(C.loadSave("nope")).toEqual(C.newSave());
    const s = C.loadSave(JSON.stringify({ coins: 50, day: 3, up: { grill: 99, seat: 1 }, stars: { 1: 3, x: 2, 2: 7 } }));
    expect(s).toMatchObject({ coins: 50, day: 3, stars: { 1: 3 } });
    expect(s.up.grill).toBe(3);
    expect(s.up.seat).toBe(1);
    expect(s.stars).not.toHaveProperty("2");
  });
});
