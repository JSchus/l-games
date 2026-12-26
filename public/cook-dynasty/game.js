/* Cook Dynasty: the restaurant, the kitchen and the shop, by L.
 * The rules live in logic.js (window.CookDynasty). */
(function () {
  "use strict";
  const C = window.CookDynasty;
  const SAVE_KEY = "logans-games:cook-dynasty";
  /** Testing only: #autopilot cooks for you; #autopilot-fast also runs 6x speed. */
  const AUTOPILOT = location.hash.startsWith("#autopilot");
  const FAST = location.hash.includes("fast") ? 6 : 1;
  const app = document.getElementById("app");

  let save = C.loadSave(read(SAVE_KEY));
  let stopDay = () => {};

  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function setSave(next) {
    save = next;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
      /* private mode: no saves */
    }
  }

  function h(tag, props, ...children) {
    const [name, ...classes] = tag.split(".");
    const el = document.createElement(name || "div");
    if (classes.length) el.className = classes.join(" ");
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "style") el.style.cssText = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
    return el;
  }
  /** Reacts the moment a finger touches (a slow tap never gets lost), plus Enter/Space. */
  function tap(el, fn) {
    el.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      fn(e);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fn(e);
      }
    });
    return el;
  }
  const btn = (cls, label, fn, attrs) => tap(h("button." + cls, attrs || {}, label), fn);
  const topEmoji = (id) => C.TOPPINGS.find((t) => t.id === id).emoji;
  const itemEmoji = (it) => (it.kind === "burger" ? "🍔" : C.ITEMS[it.kind].emoji);
  const itemLabel = (it) => (it.kind === "burger" && it.top.length ? h("span.burger", {}, "🍔", h("small", {}, it.top.map(topEmoji).join(""))) : h("span", {}, itemEmoji(it)));
  const starText = (n) => "⭐".repeat(n) + "☆".repeat(3 - n);

  /* ---------------------------------------------------------------- */
  /* Menu: play, days, upgrades                                        */
  /* ---------------------------------------------------------------- */

  function showMenu(note) {
    stopDay();
    const days = [];
    for (let d = Math.max(1, save.day - 5); d < save.day; d++) days.push(d);
    app.replaceChildren(
      h(
        "main.menu",
        {},
        h("a.back", { href: "/l-games" }, "← L Games"),
        h("h1.title", {}, "👨‍🍳 Cook Dynasty"),
        h("p.tagline", {}, "Cook fast, serve faster, build a food empire!"),
        h("div.stats", {}, h("span.pill.gold", {}, `🪙 $${save.coins}`), h("span.pill", {}, `🏆 Best day: $${save.best}`), h("span.pill", {}, `😋 ${save.served} served`)),
        note ? h("p.note", {}, note) : null,
        h("div.row.play-row", {}, btn("btn.big-btn", `▶ Day ${save.day}`, () => startDay(save.day))),
        h("p.muted.center", {}, `Goal for day ${save.day}: earn $${C.goalFor(save.day)} before 12:45.`),
        days.length
          ? h(
              "div.replay",
              {},
              h("span.muted", {}, "Play again for more stars:"),
              days.map((d) => btn("chip", `Day ${d} ${starText(save.stars[d] || 0)}`, () => startDay(d))),
            )
          : null,
        h("h2", {}, "🛠️ Upgrades"),
        h(
          "div.upgrades",
          {},
          C.UPGRADES.map((u) => {
            const lv = save.up[u.id];
            const cost = C.upgradeCost(save, u.id);
            const maxed = cost === null;
            return h(
              "div.upgrade" + (maxed ? ".maxed" : ""),
              {},
              h("span.up-emoji", {}, u.emoji),
              h("div.up-text", {}, h("b", {}, u.name, u.costs.length > 1 ? ` ${"●".repeat(lv)}${"○".repeat(u.costs.length - lv)}` : ""), h("small", {}, u.note)),
              maxed
                ? h("span.owned", {}, u.menu ? "✅ On the menu" : "✅ Max")
                : btn("btn.small" + (save.coins >= cost ? "" : ".cant"), `$${cost}`, () => {
                    const r = C.buyUpgrade(save, u.id);
                    if (r.ok) {
                      setSave(r.save);
                      showMenu(`${u.emoji} ${u.name}: done!`);
                    } else showMenu(r.msg);
                  }),
            );
          }),
        ),
        howTo(),
      ),
    );
  }

  function howTo() {
    return h(
      "details.how",
      { open: save.played === 0 ? true : null },
      h("summary", {}, "How to play"),
      h(
        "ul",
        {},
        h("li", {}, "Customers sit at the counter and show what they want in a bubble."),
        h("li", {}, "🍔 Burger: tap 🍞 Bun, add the toppings they asked for, tap the grill to cook a 🥩 patty, tap it when it's ✅ ready, then tap ✅ Wrap."),
        h("li", {}, "Don't leave patties on the grill too long: they burn 🔥!"),
        h("li", {}, "🍟 Fries and 🥤 sodas: tap to start cooking, then tap again to put them on your tray."),
        h("li", {}, "When your tray has their whole order, tap the customer to serve. Faster = bigger tip!"),
        h("li", {}, `⏰ If an order takes more than ${C.BASE_PATIENCE} minutes on the restaurant clock, they leave.`),
        h("li", {}, "Earn the day's goal to unlock the next day. Spend coins on upgrades and new food."),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* A day at the restaurant                                           */
  /* ---------------------------------------------------------------- */

  function startDay(dayNo) {
    stopDay();
    const d = C.newDay(save, dayNo);
    let paused = false;
    let raf = 0;
    let last = performance.now();
    let botWait = 0;
    let shown = 0;
    let ended = false;

    const clockEl = h("span.pill", {}, "🕛 12:00");
    const earnedEl = h("span.pill.gold", {}, "$0");
    const goalBar = h("div.goal-fill", {});
    const goalText = h("span.goal-text", {}, "");
    const pauseBtn = btn("icon-btn", "⏸", () => setPaused(!paused), { "aria-label": "Pause" });
    const toastEl = h("div.toast", { hidden: true, role: "status" });
    const msgsEl = h("div.msgs", { "aria-live": "polite" });

    // Counter seats
    const seatEls = d.seats.map((_, i) => {
      const el = h("button.seat", { "aria-label": `Seat ${i + 1}` });
      tap(el, () => doAct({ type: "serve", arg: i }, el));
      return { el, id: null, bar: null };
    });

    // Tray
    const trayItems = h("div.tray-items", {});
    const trayEl = h("div.tray", {}, h("span.label", {}, "Tray"), trayItems, btn("icon-btn.trash", "🗑️", () => doAct({ type: "trashTray" }), { "aria-label": "Empty the tray" }));

    // Grill
    const grillEls = d.grill.map((_, i) => {
      const el = h("button.slot", { "aria-label": `Grill spot ${i + 1}` });
      tap(el, () => doAct({ type: "grill", arg: i }, el));
      return el;
    });

    // Board
    const boardShow = h("div.board-show", {});
    const boardEl = h(
      "div.panel.board",
      {},
      h("div.panel-head", {}, "Burger board"),
      boardShow,
      h(
        "div.board-btns",
        {},
        btn("food", h("span", {}, "🍞", h("small", {}, "Bun")), () => doAct({ type: "bun" })),
        C.TOPPINGS.map((t) => btn("food", h("span", {}, t.emoji, h("small", {}, t.name)), () => doAct({ type: "top", arg: t.id }))),
        btn("food.wrap", h("span", {}, "✅", h("small", {}, "Wrap")), () => doAct({ type: "wrap" })),
        btn("food.bin", h("span", {}, "🗑️", h("small", {}, "Trash")), () => doAct({ type: "trashBoard" })),
      ),
    );

    // Stations
    const stationEls = Object.keys(d.stations).map((id) => {
      const def = C.STATIONS[id];
      const fill = h("div.bar-fill", {});
      const status = h("small", {}, "");
      const el = h("button.station", { "aria-label": def.name }, h("span.st-emoji", {}, def.emoji), h("b", {}, def.name), status, h("div.bar", {}, fill));
      tap(el, () => doAct({ type: "station", arg: id }, el));
      return { id, el, fill, status };
    });
    const scoopEl = d.menu.includes("icecream") ? btn("station", [h("span.st-emoji", {}, "🍦"), h("b", {}, "Ice cream"), h("small", {}, "Tap to scoop")], () => doAct({ type: "scoop" })) : null;

    const pauseEl = h(
      "div.pause",
      { hidden: true },
      h("div.pause-panel", {}, h("h2", {}, "Paused"), h("div.row", {}, btn("btn", "▶ Keep cooking", () => setPaused(false)), btn("btn.ghost", "Quit day", () => showMenu()))),
    );

    app.replaceChildren(
      h(
        "div.day",
        {},
        h("header.top", {}, h("span.pill", {}, `Day ${d.day}`), clockEl, earnedEl, pauseBtn),
        h("div.goal", {}, goalBar, goalText),
        h("section.counter", { style: `--seats:${d.seats.length}` }, seatEls.map((s) => s.el)),
        msgsEl,
        trayEl,
        h(
          "section.kitchen",
          {},
          h("div.panel.grill", {}, h("div.panel-head", {}, "Grill"), h("div.slots", {}, grillEls)),
          boardEl,
          h("div.panel.stations", {}, stationEls.map((s) => s.el), scoopEl),
        ),
        toastEl,
        pauseEl,
      ),
    );

    function setPaused(on) {
      paused = on;
      pauseEl.hidden = !on;
      last = performance.now();
    }
    function toast(text) {
      if (!text) return;
      toastEl.textContent = text;
      toastEl.hidden = false;
      clearTimeout(toast.t);
      toast.t = setTimeout(() => (toastEl.hidden = true), 1600);
    }
    function doAct(a, el) {
      if (paused || ended) return;
      const r = C.act(d, a);
      if (!r.ok && el) {
        el.classList.remove("shake");
        void el.offsetWidth;
        el.classList.add("shake");
      }
      toast(r.msg);
      update();
    }

    /* Drawing what changed */
    let trayKey = "";
    let boardKey = "";
    function update() {
      clockEl.textContent = `🕛 ${C.clockText(d)}`;
      earnedEl.textContent = `$${d.earned}`;
      const pct = Math.min(100, (d.earned / d.goal) * 100);
      goalBar.style.width = `${pct}%`;
      goalBar.classList.toggle("done", d.earned >= d.goal);
      goalText.textContent = d.earned >= d.goal ? `Goal $${d.goal} reached! ⭐ Keep going for more stars` : `Goal: $${d.goal}`;

      d.seats.forEach((c, i) => {
        const s = seatEls[i];
        const id = c ? c.id : null;
        if (id !== s.id) {
          s.id = id;
          if (c) {
            s.bar = h("div.bar-fill", {});
            s.el.replaceChildren(h("div.bubble", {}, c.order.map(itemLabel)), h("span.cust", {}, c.emoji), h("div.bar.patience", {}, s.bar));
            s.el.classList.add("busy");
          } else {
            s.bar = null;
            s.el.replaceChildren(h("span.empty", {}, "🪑"));
            s.el.classList.remove("busy", "ready");
          }
        }
        if (c && s.bar) {
          const left = Math.max(0, 1 - c.wait / c.patience);
          s.bar.style.width = `${left * 100}%`;
          s.bar.className = "bar-fill " + (left > 0.5 ? "ok" : left > 0.25 ? "meh" : "bad");
          s.el.classList.toggle("ready", !!C.matchOrder(d.tray, c.order));
        }
      });

      const tk = d.tray.map(C.keyOf).join(",");
      if (tk !== trayKey) {
        trayKey = tk;
        const slots = [];
        for (let i = 0; i < C.TRAY_MAX; i++) slots.push(h("span.tray-slot", {}, d.tray[i] ? itemLabel(d.tray[i]) : ""));
        trayItems.replaceChildren(...slots);
      }

      d.grill.forEach((slot, i) => {
        const el = grillEls[i];
        const cls = "slot " + slot.state;
        if (el.className !== cls) el.className = cls;
        let text;
        if (slot.state === "empty") text = "➕🥩";
        else if (slot.state === "cooking") text = `🥩 ${Math.round((slot.t / d.stats.grillCook) * 100)}%`;
        else if (slot.state === "cooked") text = `🥩 ✅ ${Math.ceil(C.BURN_AFTER - slot.t)}`;
        else text = "🔥 Burnt!";
        if (el.textContent !== text) el.textContent = text;
      });

      const bk = d.board ? `${d.board.patty}|${d.board.top.join("+")}` : "";
      if (bk !== boardKey) {
        boardKey = bk;
        boardShow.replaceChildren(
          d.board
            ? h("span.stack", {}, "🍞", d.board.patty ? "🥩" : h("span.missing", {}, "🥩?"), d.board.top.map(topEmoji).join(""))
            : h("span.muted", {}, "Tap 🍞 Bun to start a burger"),
        );
      }

      for (const s of stationEls) {
        const st = d.stations[s.id];
        const item = C.STATIONS[s.id].item;
        const ready = d.shelf[item];
        const text = ready ? `${ready} ready: tap to take` : st.busy ? "Cooking…" : "Tap to cook";
        if (s.status.textContent !== text) s.status.textContent = text;
        s.fill.style.width = st.busy ? `${(st.t / C.cookTime(d, s.id)) * 100}%` : ready ? "100%" : "0%";
        s.el.classList.toggle("has", ready > 0);
      }

      for (const m of d.msgs) {
        if (m.id <= shown) continue;
        shown = m.id;
        const el = h("div.msg." + m.kind, {}, m.text);
        msgsEl.prepend(el);
        setTimeout(() => el.remove(), 3500);
        while (msgsEl.children.length > 3) msgsEl.lastChild.remove();
      }
    }

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused && !ended) {
        for (let i = 0; i < FAST && !d.over; i++) {
          C.step(d, dt);
          if (AUTOPILOT) {
            botWait -= dt;
            if (botWait <= 0) {
              botWait = 0.4;
              const a = C.botAction(d);
              if (a) C.act(d, a);
            }
          }
        }
        update();
        if (d.over) {
          ended = true;
          setTimeout(() => showEnd(d), 1200);
        }
      }
      raf = requestAnimationFrame(frame);
    }

    /* Phones: fast taps (double-tap) and two fingers (pinch) would zoom the page. */
    let lastTouchEnd = 0;
    const noZoom = (e) => e.preventDefault();
    const onTouchEnd = (e) => {
      const now = Date.now();
      if (now - lastTouchEnd < 400) e.preventDefault();
      lastTouchEnd = now;
    };
    const onKey = (e) => {
      if (e.key === "p" || e.key === "Escape") setPaused(!paused);
    };
    document.addEventListener("gesturestart", noZoom, { passive: false });
    document.addEventListener("gesturechange", noZoom, { passive: false });
    document.addEventListener("dblclick", noZoom, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: false });
    window.addEventListener("keydown", onKey);

    update();
    raf = requestAnimationFrame(frame);
    stopDay = () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("gesturestart", noZoom);
      document.removeEventListener("gesturechange", noZoom);
      document.removeEventListener("dblclick", noZoom);
      document.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("keydown", onKey);
      stopDay = () => {};
    };
    window.__cookDynasty = d; // for the browser tests
  }

  /* ---------------------------------------------------------------- */
  /* End of the day                                                    */
  /* ---------------------------------------------------------------- */

  function showEnd(d) {
    stopDay();
    const r = d.result;
    const done = C.finishDay(save, r);
    setSave(done.save);
    app.replaceChildren(
      h(
        "main.menu.end",
        {},
        h("h1.title", {}, r.passed ? "🔔 Great shift!" : "🔔 Closing time"),
        h("p.stars", { "aria-label": `${r.stars} stars` }, starText(r.stars)),
        h("p.tagline", {}, r.passed ? `You beat the goal of $${r.goal}!` : `So close! The goal was $${r.goal}. Try again: you keep the coins you earned.`),
        done.newBest ? h("p.note", {}, `🏆 New best day: $${r.earned}!`) : null,
        h(
          "div.end-stats",
          {},
          h("div", {}, h("b", {}, `$${r.earned}`), h("small", {}, "earned")),
          h("div", {}, h("b", {}, `$${r.tips}`), h("small", {}, "in tips")),
          h("div", {}, h("b", {}, String(r.served)), h("small", {}, "served")),
          h("div", {}, h("b", {}, String(r.lost)), h("small", {}, "walked out")),
        ),
        h(
          "div.row.play-row",
          {},
          r.passed && done.unlocked ? btn("btn.big-btn", `▶ Day ${r.day + 1}`, () => startDay(r.day + 1)) : btn("btn.big-btn", "↻ Try again", () => startDay(r.day)),
          btn("btn.ghost", "🛠️ Upgrades", () => showMenu()),
        ),
      ),
    );
    if (AUTOPILOT) setTimeout(() => startDay(save.day), 1500);
  }

  showMenu();
  if (AUTOPILOT) startDay(save.day);
})();
