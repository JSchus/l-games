/* Guard the Bed: the menu, the islands and the controls, by L.
 * The rules live in logic.js (window.GuardTheBed). */
(function () {
  "use strict";
  const G = window.GuardTheBed;
  const SAVE_KEY = "logans-games:guard-the-bed";
  /** Testing only: #autopilot plays for you; add "fast" (#autopilot-fast) to run 6x speed. */
  const AUTOPILOT = location.hash.startsWith("#autopilot");
  const FAST = location.hash.includes("fast") ? 6 : 1;
  const app = document.getElementById("app");
  const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

  let save = G.loadSave(read(SAVE_KEY));
  let stopGame = () => {};

  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode: no saves */
    }
  }
  function setSave(next) {
    save = next;
    write(SAVE_KEY, JSON.stringify(save));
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
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const costText = (cost) => [cost.iron ? `${cost.iron} ⚪ iron` : "", cost.gold ? `${cost.gold} 🟡 gold` : ""].filter(Boolean).join(" + ");

  /* ---------------------------------------------------------------- */
  /* Menu                                                              */
  /* ---------------------------------------------------------------- */

  function showMenu() {
    stopGame();
    const next = G.nextUnlock(save);
    app.replaceChildren(
      h(
        "main.menu",
        {},
        h("a.back", { href: "/l-games" }, "← L Games"),
        h("h1.title", {}, "🛏️ Guard the Bed"),
        h("p.tagline", {}, "Defend your bed. Break theirs. Last team standing wins!"),
        h("div.stats", {}, h("span.pill", {}, `🏆 ${save.wins} win${save.wins === 1 ? "" : "s"}`), h("span.pill", {}, `🎮 ${save.played} played`)),
        h("h2", {}, "Pick your character"),
        h(
          "div.chars",
          {},
          G.CHARACTERS.map((c) => {
            const open = G.isUnlocked(save, c.id);
            return h(
              "button.char" + (save.character === c.id ? ".picked" : "") + (open ? "" : ".locked"),
              {
                "aria-pressed": String(save.character === c.id),
                disabled: !open,
                onclick: () => {
                  setSave({ ...save, character: c.id });
                  showMenu();
                },
              },
              h("span.char-emoji", {}, open ? c.emoji : "🔒"),
              h("b", {}, c.name),
              h("small", {}, open ? c.perk : `Win ${c.wins} game${c.wins === 1 ? "" : "s"}`),
            );
          }),
        ),
        next ? h("p.muted.center", {}, `Next unlock: ${next.emoji} ${next.name} at ${next.wins} wins.`) : h("p.muted.center", {}, "You unlocked everyone! 🎉"),
        h("h2", {}, "Computer teams"),
        h(
          "div.row",
          {},
          Object.entries(G.DIFFICULTY).map(([id, d]) =>
            h(
              "button.btn.ghost" + (save.difficulty === id ? ".on" : ""),
              {
                "aria-pressed": String(save.difficulty === id),
                onclick: () => {
                  setSave({ ...save, difficulty: id });
                  showMenu();
                },
              },
              `${d.name}${save.winsBy[id] ? ` · 🏆${save.winsBy[id]}` : ""}`,
            ),
          ),
        ),
        h("div.row.play-row", {}, h("button.btn.big-btn", { onclick: startMatch }, "▶ PLAY")),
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
        h("li", {}, "You're 🔵 Blue. Red, Green and Yellow are computer teams on their own sky islands."),
        h("li", {}, "Stand on your ⚙️ spawner to pick up ⚪ iron and 🟡 gold."),
        h("li", {}, `Walk up to the ${G.MERCHANTS.blocks.emoji} ${G.MERCHANTS.blocks.name} for planks and walls, and the ${G.MERCHANTS.effects.emoji} ${G.MERCHANTS.effects.name} for effects that last the whole game.`),
        h("li", {}, "🧱 Place: facing the sky lays a plank bridge; facing ground puts up a wall. Wall in your bed!"),
        h("li", {}, "🗡️ Hit: hit players (knock them off the edge!), break walls, and break enemy beds."),
        h("li", {}, "While your 🛏️ bed stands, you come back after a fall. Once it's broken, you don't."),
        h("li", {}, "⏰ At 4:00 left: gold rush. At 2:00 left: every bed collapses. Last team standing wins!"),
        TOUCH ? null : h("li", {}, "Keys: WASD or arrows to move · Space = hit · E = place · Q = change wall · 1–5 = buy · P = pause"),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* The match                                                         */
  /* ---------------------------------------------------------------- */

  function startMatch() {
    stopGame();
    const m = G.newMatch({ character: save.character, difficulty: save.difficulty, autopilot: AUTOPILOT });
    const you = m.players[0];
    const input = { mx: 0, my: 0, hit: false, place: false, cycle: false, buy: null };
    const keys = new Set();
    let paused = false;
    let raf = 0;
    let last = performance.now();
    let shownMsg = 0;
    let shopKind = null;
    let shopKey = "";
    let hudAt = 0;
    let ended = false;

    const canvas = h("canvas.world", { "aria-label": "The sky islands" });
    const ctx = canvas.getContext("2d");
    const timeEl = h("span.pill.time", {}, "6:00");
    const eventEl = h("span.event", {}, "");
    const bedsEl = h("div.beds", {});
    const ironEl = h("span.pill", {}, "⚪ 0");
    const goldEl = h("span.pill", {}, "🟡 0");
    const hpEl = h("div.hp", {});
    const msgsEl = h("div.msgs", { "aria-live": "polite" });
    const shopEl = h("div.shop", { hidden: true });
    const bannerEl = h("div.banner", { hidden: true });
    const wallBtn = h("button.ctl.wall", { "aria-label": "Change wall", onpointerdown: (e) => (e.preventDefault(), (input.cycle = true)) }, "");
    const placeBtn = h("button.ctl.place", { "aria-label": "Place", onpointerdown: (e) => (e.preventDefault(), (input.place = true)) }, "🧱", h("small", {}, ""));
    const hitBtn = h(
      "button.ctl.hit",
      {
        "aria-label": "Hit",
        onpointerdown: (e) => {
          e.preventDefault();
          hitHeld = true;
        },
        onpointerup: () => (hitHeld = false),
        onpointercancel: () => (hitHeld = false),
        onpointerleave: () => (hitHeld = false),
      },
      "🗡️",
    );
    let hitHeld = false;
    const stick = h("div.stick", { "aria-hidden": "true" }, h("div.knob", {}));
    const pauseBtn = h(
      "button.icon-btn",
      {
        "aria-label": "Pause",
        onpointerdown: (e) => {
          e.preventDefault();
          setPaused(!paused);
        },
        onkeydown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setPaused(!paused)),
      },
      "⏸",
    );
    const pauseEl = h(
      "div.pause",
      { hidden: true },
      h("div.panel", {}, h("h2", {}, "Paused"), h("div.row", {}, h("button.btn", { onclick: () => setPaused(false) }, "▶ Keep playing"), h("button.btn.ghost", { onclick: showMenu }, "Quit to menu"))),
    );

    app.replaceChildren(
      h(
        "div.match",
        {},
        canvas,
        h("div.hud-top", {}, h("div.hud-row", {}, timeEl, eventEl, bedsEl, pauseBtn), h("div.hud-row", {}, ironEl, goldEl, hpEl)),
        msgsEl,
        shopEl,
        bannerEl,
        h("div.controls" + (TOUCH ? ".touch" : ""), {}, stick, h("div.buttons", {}, wallBtn, placeBtn, hitBtn)),
        pauseEl,
      ),
    );

    function setPaused(on) {
      paused = on;
      pauseEl.hidden = !on;
      last = performance.now();
    }

    /* Joystick: anywhere on the left half of the screen. */
    let stickId = null;
    let sx = 0;
    let sy = 0;
    function onDown(e) {
      if (e.target.closest("button, .shop, .pause")) return;
      if (e.clientX > innerWidth * 0.55 || stickId !== null) return;
      stickId = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      stick.style.left = `${sx}px`;
      stick.style.top = `${sy}px`;
      stick.classList.add("on");
      e.preventDefault();
    }
    function onMove(e) {
      if (e.pointerId !== stickId) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      const len = Math.hypot(dx, dy);
      const k = Math.min(1, len / 50);
      input.mx = len ? (dx / len) * k : 0;
      input.my = len ? (dy / len) * k : 0;
      stick.firstChild.style.transform = `translate(${input.mx * 34}px, ${input.my * 34}px)`;
    }
    function onUp(e) {
      if (e.pointerId !== stickId) return;
      stickId = null;
      input.mx = input.my = 0;
      stick.classList.remove("on");
      stick.firstChild.style.transform = "";
    }
    function onKey(e) {
      const k = e.key.toLowerCase();
      if (e.type === "keydown") {
        if (k === "p" || k === "escape") return setPaused(!paused);
        if (k === "e" || k === "k") input.place = true;
        if (k === "q") input.cycle = true;
        if (/^[1-5]$/.test(k) && shopKind) {
          const item = (shopKind === "blocks" ? G.BLOCK_ITEMS : G.EFFECT_ITEMS)[Number(k) - 1];
          if (item) input.buy = item.id;
        }
        if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
        keys.add(k);
      } else keys.delete(k);
    }
    window.addEventListener("pointerdown", onDown, { passive: false });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    const onBlur = () => keys.clear();
    window.addEventListener("blur", onBlur);

    /* Phones: fast taps (double-tap) and two thumbs at once (pinch) would zoom
       the page and push the buttons off screen. Block both while playing. */
    let lastTouchEnd = 0;
    const noZoom = (e) => e.preventDefault();
    const onTouchMove = (e) => e.preventDefault();
    const onTouchEnd = (e) => {
      const now = Date.now();
      if (now - lastTouchEnd < 400) e.preventDefault();
      lastTouchEnd = now;
    };
    document.addEventListener("gesturestart", noZoom, { passive: false });
    document.addEventListener("gesturechange", noZoom, { passive: false });
    document.addEventListener("dblclick", noZoom, { passive: false });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: false });
    unzoom();

    function readKeys() {
      if (stickId !== null) return;
      const x = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
      const y = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
      input.mx = x;
      input.my = y;
    }

    /* Shop panel (opens by itself next to a merchant). */
    function renderShop() {
      const kind = ended ? null : G.nearShop(m, you);
      if (kind !== shopKind) {
        shopKind = kind;
        shopKey = "";
        shopEl.hidden = !kind;
        shopEl.dataset.kind = kind || "";
      }
      if (!kind) return;
      const mer = G.MERCHANTS[kind];
      const items = kind === "blocks" ? G.BLOCK_ITEMS : G.EFFECT_ITEMS;
      // Rebuild only when something changes: rebuilding under a finger loses the tap.
      const key = kind + items.map((it) => `${!!you.effects[it.id]}${G.canAfford(you, it.cost)}`).join();
      if (key === shopKey) return;
      shopKey = key;
      shopEl.replaceChildren(
        h("div.shop-head", {}, h("span.shop-emoji", {}, mer.emoji), h("div", {}, h("b", {}, mer.name), h("small", {}, mer.sells))),
        h(
          "div.shop-items",
          {},
          items.map((it, i) => {
            const owned = kind === "effects" && you.effects[it.id];
            return h(
              "button.item" + (owned ? ".owned" : ""),
              {
                disabled: owned || !G.canAfford(you, it.cost),
                "data-item": it.id,
                onpointerdown: (e) => {
                  e.preventDefault();
                  input.buy = it.id;
                },
                onclick: (e) => e.detail === 0 && (input.buy = it.id), // keyboard only (Enter/Space); taps buy on pointerdown
              },
              h("span.item-emoji", {}, it.emoji),
              h("span.item-text", {}, h("b", {}, it.name), h("small", {}, owned ? "✅ You have it" : costText(it.cost)), owned ? null : h("small.note", {}, it.note)),
              TOUCH ? null : h("kbd", {}, String(i + 1)),
            );
          }),
        ),
      );
    }

    function renderHud() {
      const left = G.timeLeft(m);
      timeEl.textContent = `⏰ ${clock(left)}`;
      const ev = G.nextEvent(m);
      eventEl.textContent = left > 0 ? `${ev.name} in ${clock(ev.in)}` : "";
      bedsEl.replaceChildren(
        ...m.teams.map((t) =>
          h("span.bed-icon" + (t.out ? ".out" : t.bed ? "" : ".broken"), { style: `--c:${t.color}`, title: `${t.name}: ${t.out ? "out" : t.bed ? "bed safe" : "no bed"}` }, t.out ? "☠️" : t.bed ? "🛏️" : "💔"),
        ),
      );
      ironEl.textContent = `⚪ ${you.iron}`;
      goldEl.textContent = `🟡 ${you.gold}`;
      const max = G.stats(you).maxHp;
      hpEl.textContent = you.dead ? (you.out ? "☠️ Out" : `💫 Back in ${Math.ceil(you.respawn)}…`) : `❤️ ${Math.ceil(you.hp)}/${max}`;
      const w = you.sel;
      wallBtn.replaceChildren(G.WALLS[w].emoji, h("small", {}, `×${you.blocks[w]}`));
      placeBtn.lastChild.textContent = `🟫${you.blocks.plank}`;
      renderShop();
    }

    function showMessages() {
      for (const msg of m.msgs) {
        if (msg.id <= shownMsg) continue;
        shownMsg = msg.id;
        const el = h("div.msg." + msg.kind, {}, msg.text);
        msgsEl.prepend(el);
        setTimeout(() => el.remove(), 4500);
        while (msgsEl.children.length > 4) msgsEl.lastChild.remove();
      }
    }
    function banner(text, ms) {
      bannerEl.textContent = text;
      bannerEl.hidden = false;
      clearTimeout(banner.t);
      banner.t = setTimeout(() => (bannerEl.hidden = true), ms || 1800);
    }
    banner(TOUCH ? "👈 Drag on the left side to move · 🧱 build · 🗡️ hit" : "WASD or arrows to move · E build · Space hit", 4000);

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused && !ended) {
        readKeys();
        input.hit = hitHeld || keys.has(" ") || keys.has("j");
        const steps = FAST;
        for (let i = 0; i < steps && !m.over; i++) {
          const r = G.step(m, dt, input);
          input.place = input.cycle = false;
          if (r.reason) banner(r.reason);
          if (r.bought) banner(`${r.bought.emoji} ${r.bought.name}!`);
          input.buy = null;
        }
        showMessages();
        if (now - hudAt > 120) {
          hudAt = now;
          renderHud();
        }
        if (m.over) {
          ended = true;
          renderHud();
          setTimeout(() => showEnd(m), 1400);
        }
      }
      draw(ctx, canvas, m);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    renderHud();

    stopGame = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("gesturestart", noZoom);
      document.removeEventListener("gesturechange", noZoom);
      document.removeEventListener("dblclick", noZoom);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      stopGame = () => {};
    };
    window.__guardTheBed = m; // for the browser tests
  }

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */

  /** Resets a pinch zoom (re-applying the viewport settings snaps iPhone Safari back). */
  function unzoom() {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta || !window.visualViewport || window.visualViewport.scale <= 1.01) return;
    const content = meta.getAttribute("content");
    meta.setAttribute("content", content + ", minimum-scale=1");
    setTimeout(() => meta.setAttribute("content", content), 300);
  }

  const STARS = Array.from({ length: 90 }, (_, i) => ({ x: (i * 97.3) % 1, y: (i * 61.7) % 1, s: 1 + (i % 3) }));
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';

  function draw(ctx, canvas, m) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const hgt = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hgt * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const you = m.players[0];
    const team = m.teams[0];
    const tile = Math.max(30, Math.min(60, Math.min(w, hgt) / 10));
    const camX = you.dead ? team.spawnX + 0.5 : you.x;
    const camY = you.dead ? team.spawnY + 0.5 : you.y;
    const ox = w / 2 - camX * tile;
    const oy = hgt / 2 - camY * tile;

    // Sky
    const g = ctx.createLinearGradient(0, 0, 0, hgt);
    g.addColorStop(0, "#0b1440");
    g.addColorStop(1, "#1d0f3d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = "#ffffff55";
    for (const s of STARS) ctx.fillRect(((s.x * w - camX * 4) % w + w) % w, ((s.y * hgt - camY * 4) % hgt + hgt) % hgt, s.s, s.s);

    const x0 = Math.max(0, Math.floor(-ox / tile) - 1);
    const y0 = Math.max(0, Math.floor(-oy / tile) - 1);
    const x1 = Math.min(G.SIZE - 1, Math.ceil((w - ox) / tile));
    const y1 = Math.min(G.SIZE - 1, Math.ceil((hgt - oy) / tile));
    const T = G.T;

    // Island sides (a bit of dirt under every edge)
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = G.tileAt(m, x, y);
        if (t === T.VOID || G.tileAt(m, x, y + 1) !== T.VOID) continue;
        const px = ox + x * tile;
        const py = oy + (y + 1) * tile;
        ctx.fillStyle = t === T.PLANK ? "#6b4423" : "#7c4a24";
        ctx.fillRect(px, py, tile, tile * 0.28);
        ctx.fillStyle = "#00000033";
        ctx.fillRect(px, py + tile * 0.18, tile, tile * 0.1);
      }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = G.tileAt(m, x, y);
        if (t === T.VOID) continue;
        const i = y * G.SIZE + x;
        const px = ox + x * tile;
        const py = oy + y * tile;
        const owner = m.owner[i];
        const col = owner >= 0 ? G.TEAMS[owner] : null;
        // ground under everything
        if (t === T.PLANK || (t >= T.WOOL && t <= T.STONE && m.under[i] === T.PLANK)) plank(ctx, px, py, tile);
        else {
          ctx.fillStyle = (x + y) % 2 ? "#4caf50" : "#45a449";
          ctx.fillRect(px, py, tile, tile);
          if (col && t !== T.PLANK) {
            ctx.fillStyle = col.color + "22";
            ctx.fillRect(px, py, tile, tile);
          }
        }
        if (t === T.WOOL || t === T.WOOD || t === T.STONE) wall(ctx, px, py, tile, t, col, m.hp[i]);
        else if (t === T.BED) bed(ctx, px, py, tile, col, m.hp[i]);
        else if (t === T.SPAWNER) spawner(ctx, px, py, tile, m.piles.find((p) => p.x === x && p.y === y));
        else if (t === T.SHOP_BLOCKS || t === T.SHOP_EFFECTS) {
          const mer = G.MERCHANTS[t === T.SHOP_BLOCKS ? "blocks" : "effects"];
          ctx.fillStyle = "#00000030";
          ctx.beginPath();
          ctx.ellipse(px + tile / 2, py + tile * 0.8, tile * 0.32, tile * 0.1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = `${tile * 0.7}px ${EMOJI_FONT}`;
          ctx.fillStyle = "#fff";
          ctx.fillText(mer.emoji, px + tile / 2, py + tile * 0.48);
          ctx.font = `bold ${Math.max(9, tile * 0.22)}px system-ui, sans-serif`;
          ctx.fillStyle = "#fff";
          ctx.fillText(t === T.SHOP_BLOCKS ? "🧱 SHOP" : "✨ SHOP", px + tile / 2, py - tile * 0.08);
        }
      }

    // Where your next block goes
    if (!you.dead && !m.over) {
      const f = G.facingTile(you);
      const ft = G.tileAt(m, f.x, f.y);
      if (ft === T.VOID || ft === T.GRASS || ft === T.PLANK || (ft >= T.WOOL && ft <= T.STONE)) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = ft === T.VOID ? "#fde68a" : "#ffffffaa";
        ctx.strokeRect(ox + f.x * tile + 3, oy + f.y * tile + 3, tile - 6, tile - 6);
        ctx.restore();
      }
    }

    // Players
    for (const p of m.players) {
      if (p.dead || p.out) continue;
      const px = ox + p.x * tile;
      const py = oy + p.y * tile;
      const col = G.TEAMS[p.team];
      ctx.fillStyle = "#00000040";
      ctx.beginPath();
      ctx.ellipse(px, py + tile * 0.28, tile * 0.3, tile * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col.color;
      ctx.beginPath();
      ctx.arc(px, py, tile * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = p.idx === 0 ? "#fff" : col.light;
      ctx.stroke();
      // facing arrow
      const a = Math.atan2(p.fy, p.fx);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(a) * tile * 0.5, py + Math.sin(a) * tile * 0.5);
      ctx.lineTo(px + Math.cos(a + 0.4) * tile * 0.36, py + Math.sin(a + 0.4) * tile * 0.36);
      ctx.lineTo(px + Math.cos(a - 0.4) * tile * 0.36, py + Math.sin(a - 0.4) * tile * 0.36);
      ctx.fill();
      if (p.cd > 0.25) {
        ctx.strokeStyle = "#ffffffcc";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, tile * 0.62, a - 0.7, a + 0.7);
        ctx.stroke();
      }
      ctx.font = `${tile * 0.42}px ${EMOJI_FONT}`;
      ctx.fillText(G.charById(p.char).emoji, px, py + 1);
      // health bar
      const max = G.stats(p).maxHp;
      ctx.fillStyle = "#0008";
      ctx.fillRect(px - tile * 0.35, py - tile * 0.58, tile * 0.7, 5);
      ctx.fillStyle = p.hp / max > 0.5 ? "#4ade80" : p.hp / max > 0.25 ? "#facc15" : "#f87171";
      ctx.fillRect(px - tile * 0.35, py - tile * 0.58, tile * 0.7 * Math.max(0, p.hp / max), 5);
      if (p.idx === 0) {
        ctx.font = `bold ${Math.max(10, tile * 0.22)}px system-ui, sans-serif`;
        ctx.fillStyle = "#fff";
        ctx.fillText("YOU", px, py - tile * 0.75);
      }
    }

    // Hits and chips
    for (const f of m.fx) {
      const age = (m.t - f.t) / 0.6;
      ctx.strokeStyle = f.kind === "bed" ? `rgba(255,80,80,${1 - age})` : `rgba(255,255,255,${1 - age})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ox + f.x * tile, oy + f.y * tile, tile * (0.2 + age * (f.kind === "bed" ? 1.4 : 0.5)), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function plank(ctx, px, py, s) {
    ctx.fillStyle = "#b7793f";
    ctx.fillRect(px, py, s, s);
    ctx.strokeStyle = "#8a5a2b";
    ctx.lineWidth = 1;
    for (let k = 1; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(px, py + (s * k) / 3);
      ctx.lineTo(px + s, py + (s * k) / 3);
      ctx.stroke();
    }
  }

  function wall(ctx, px, py, s, t, col, hp) {
    const T = G.T;
    const kind = t === T.WOOL ? "wool" : t === T.WOOD ? "wood" : "stone";
    const top = t === T.WOOL ? (col ? col.light : "#eee") : t === T.WOOD ? "#a0672f" : "#a3a3a3";
    const side = t === T.WOOL ? (col ? col.color : "#ccc") : t === T.WOOD ? "#6e4520" : "#6b6b6b";
    ctx.fillStyle = side;
    ctx.fillRect(px + 1, py + s * 0.1, s - 2, s * 0.9);
    ctx.fillStyle = top;
    ctx.fillRect(px + 1, py - s * 0.12, s - 2, s * 0.82);
    ctx.strokeStyle = "#0003";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 1.5, py - s * 0.12 + 0.5, s - 3, s * 0.82);
    if (t === T.WOOD) {
      ctx.strokeStyle = "#7a4c22";
      for (let k = 1; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(px + (s * k) / 4, py - s * 0.1);
        ctx.lineTo(px + (s * k) / 4, py + s * 0.68);
        ctx.stroke();
      }
    }
    // cracks as it gets hit
    const full = G.WALLS[kind].hp;
    if (hp < full) {
      ctx.strokeStyle = "#000a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + s * 0.2, py);
      ctx.lineTo(px + s * 0.45, py + s * 0.3);
      ctx.lineTo(px + s * 0.35, py + s * 0.55);
      if (hp < full / 2) {
        ctx.moveTo(px + s * 0.8, py + s * 0.05);
        ctx.lineTo(px + s * 0.55, py + s * 0.35);
        ctx.lineTo(px + s * 0.7, py + s * 0.6);
      }
      ctx.stroke();
    }
  }

  function bed(ctx, px, py, s, col, hp) {
    ctx.fillStyle = "#5b3a1e";
    ctx.fillRect(px + s * 0.08, py + s * 0.05, s * 0.84, s * 0.9);
    ctx.fillStyle = col ? col.color : "#c33";
    ctx.fillRect(px + s * 0.12, py + s * 0.32, s * 0.76, s * 0.58);
    ctx.fillStyle = "#fff";
    ctx.fillRect(px + s * 0.18, py + s * 0.1, s * 0.64, s * 0.2);
    ctx.fillStyle = "#0008";
    ctx.fillRect(px + s * 0.1, py - s * 0.18, s * 0.8, 5);
    ctx.fillStyle = "#f472b6";
    ctx.fillRect(px + s * 0.1, py - s * 0.18, s * 0.8 * (hp / G.BED_HP), 5);
  }

  function spawner(ctx, px, py, s, pile) {
    ctx.fillStyle = "#64748b";
    ctx.fillRect(px + s * 0.1, py + s * 0.1, s * 0.8, s * 0.8);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(px + s * 0.18, py + s * 0.18, s * 0.64, s * 0.64);
    if (!pile) return;
    const n = Math.min(8, pile.iron);
    for (let k = 0; k < n; k++) {
      ctx.fillStyle = "#e5e7eb";
      ctx.beginPath();
      ctx.arc(px + s * (0.28 + (k % 4) * 0.15), py + s * (0.38 + Math.floor(k / 4) * 0.2), s * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    const gcount = Math.min(4, pile.gold);
    for (let k = 0; k < gcount; k++) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(px + s * (0.28 + k * 0.15), py + s * 0.72, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ---------------------------------------------------------------- */
  /* The end                                                           */
  /* ---------------------------------------------------------------- */

  function showEnd(m) {
    stopGame();
    const r = m.result;
    const done = G.recordResult(save, r, m.difficulty);
    setSave(done.save);
    const placeText = ["", "1st", "2nd", "3rd", "4th"][r.place] || `${r.place}th`;
    app.replaceChildren(
      h(
        "main.menu.end",
        {},
        h("h1.title", {}, r.won ? "🏆 You win!" : "🛏️ Good try!"),
        h("p.tagline", {}, r.won ? "Your team is the last one standing!" : `${r.winnerName} won this time. You came ${placeText}.`),
        h(
          "div.end-stats",
          {},
          h("div", {}, h("b", {}, String(r.kills)), h("small", {}, "knock-outs")),
          h("div", {}, h("b", {}, String(r.beds)), h("small", {}, "beds broken")),
          h("div", {}, h("b", {}, clock(r.seconds)), h("small", {}, "time")),
        ),
        done.unlocked.map((c) => h("div.unlock", {}, h("span.char-emoji", {}, c.emoji), h("div", {}, h("b", {}, `New character: ${c.name}!`), h("small", {}, c.perk)))),
        h("div.row.play-row", {}, h("button.btn.big-btn", { onclick: startMatch }, "▶ Play again"), h("button.btn.ghost", { onclick: showMenu }, "Menu")),
      ),
    );
  }

  showMenu();
  if (AUTOPILOT) startMatch();
})();
