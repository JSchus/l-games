/*
 * Raise, Buy, Battle: screens and buttons. Everything that matters (silver,
 * XP, battles, accounts) happens on the server; this page shows it.
 */
(function () {
  "use strict";
  var R = window.RBB;
  var API = "/l-games/api/rbb/";
  var app = document.getElementById("app");

  var state = null; // what the server last said
  var view = { tab: "worlds", open: null, auth: "signin", busy: false, toast: "", toastBad: false };
  // What's typed in the boxes, so redrawing the screen never wipes it.
  var form = { u: "", p: "", g: false, friend: "" };

  // ---- tiny helpers -------------------------------------------------------

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs)
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === "class") el.className = v;
        else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
        else if (k === "text") el.textContent = v;
        else el.setAttribute(k, v === true ? "" : v);
      });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }

  function call(path, body) {
    return fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || "Something went wrong. Try again!");
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function toast(msg, bad) {
    view.toast = msg;
    view.toastBad = !!bad;
    render();
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { view.toast = ""; render(); }, 3500);
  }

  function refresh() {
    return call("state").then(
      function (s) { state = s; render(); },
      function (err) {
        if (err.status === 401) state = null;
        else if (err.status === 503) view.closed = err.message;
        else view.loadError = err.message;
        render();
      },
    );
  }

  function act(path, body) {
    if (view.busy) return Promise.resolve();
    view.busy = true;
    render();
    return call(path, body).then(
      function (res) {
        view.busy = false;
        if (res.state) state = res.state;
        if (res.battle) showBattle(res.battle, res.youAre || 0, res.message);
        else if (res.message) toast(res.message);
        else render();
        return res;
      },
      function (err) {
        view.busy = false;
        if (err.status === 401) { state = null; render(); }
        toast(err.message, true);
      },
    );
  }

  function species(id) { return state.species[id]; }
  function myDragons() { return state.species.filter(function (s) { return s.dragon; }); }

  // ---- screens --------------------------------------------------------------

  function render() {
    app.textContent = "";
    if (view.closed) app.appendChild(closedScreen());
    else if (!state) app.appendChild(authScreen());
    else app.appendChild(gameScreen());
    if (view.battle) app.appendChild(battleModal());
    if (view.toast) app.appendChild(h("div", { class: "toast" + (view.toastBad ? " bad" : ""), role: "status" }, view.toast));
  }

  function closedScreen() {
    return h("main", { class: "wrap center" },
      h("div", { class: "big" }, "🐉"),
      h("h1", null, "Raise, Buy, Battle"),
      h("p", { class: "muted" }, view.closed),
      h("a", { class: "btn ghost", href: "/l-games" }, "← All games"));
  }

  function authScreen() {
    var isNew = view.auth === "signup";
    var user = h("input", { id: "u", autocomplete: "username", maxlength: "16", placeholder: "e.g. FireRider42", autocapitalize: "off", spellcheck: "false", oninput: function (e) { form.u = e.target.value; } });
    var pass = h("input", { id: "p", type: "password", autocomplete: isNew ? "new-password" : "current-password", maxlength: "72", oninput: function (e) { form.p = e.target.value; } });
    var grown = h("input", { id: "g", type: "checkbox", onchange: function (e) { form.g = e.target.checked; } });
    user.value = form.u;
    pass.value = form.p;
    grown.checked = form.g;
    function submit(e) {
      e.preventDefault();
      var body = { username: form.u.trim(), password: form.p };
      if (isNew) body.grownUp = form.g;
      act(isNew ? "signup" : "login", body).then(function (res) {
        if (res && res.ok) {
          form.p = "";
          refresh();
        }
      });
    }
    return h("main", { class: "wrap auth" },
      h("a", { class: "back muted", href: "/l-games" }, "← All games"),
      h("header", { class: "center" },
        h("div", { class: "big" }, "🐉"),
        h("h1", null, "Raise, Buy, Battle"),
        h("p", { class: "muted" }, "Raise 20 dragons in 20 worlds, buy eggs and dragon fruit with silver dollars, and battle your friends!")),
      h("div", { class: "tabs" },
        h("button", { class: !isNew ? "on" : "", onclick: function () { view.auth = "signin"; render(); } }, "Sign in"),
        h("button", { class: isNew ? "on" : "", onclick: function () { view.auth = "signup"; render(); } }, "New player")),
      h("form", { class: "panel", onsubmit: submit },
        h("label", { for: "u" }, "Username"),
        user,
        isNew && h("p", { class: "hint" }, "Make one up: 3–16 letters, numbers or _. Never use your real name!"),
        h("label", { for: "p" }, "Password"),
        pass,
        isNew && h("p", { class: "hint" }, "At least 6 letters. Write it down somewhere safe: we can't reset it."),
        isNew && h("label", { class: "check" }, grown, " A grown-up said I can make an account"),
        h("button", { class: "btn", type: "submit", disabled: view.busy }, view.busy ? "…" : isNew ? "Make my account" : "Sign in")),
      h("p", { class: "muted small center" }, "Your account only has your username and password: no email, no real name."));
  }

  function gameScreen() {
    var tabs = [["worlds", "🌍 Worlds"], ["fights", "⚔️ Fights" + (state.incoming.length ? " (" + state.incoming.length + ")" : "")]];
    return h("main", { class: "wrap" },
      h("header", { class: "top" },
        h("a", { class: "muted", href: "/l-games" }, "←"),
        h("h1", null, "🐉 Raise, Buy, Battle"),
        h("span", { class: "pill" }, "🪙 " + R.money(state.silver)),
        h("button", { class: "link", onclick: function () { act("logout", {}).then(function () { state = null; view.auth = "signin"; view.tab = "worlds"; view.open = null; form.u = form.p = form.friend = ""; render(); }); } }, "Sign out")),
      h("p", { class: "muted small" }, "Signed in as ", h("strong", null, state.username), " · ", myDragons().length + "/20 dragons · " + state.worlds + "/20 worlds open"),
      state.master && h("div", { class: "banner" }, "🏆 Dragon Master! You raised all 20 dragons!"),
      h("div", { class: "tabs" }, tabs.map(function (t) {
        return h("button", { class: view.tab === t[0] ? "on" : "", onclick: function () { view.tab = t[0]; view.open = null; refresh(); } }, t[1]);
      })),
      view.tab === "worlds" ? (view.open !== null ? dragonPanel(species(view.open)) : worldsGrid()) : fightsPanel());
  }

  function bar(part, whole) {
    return h("div", { class: "bar" }, h("i", { style: "width:" + R.percent(part, whole) + "%" }));
  }

  function worldsGrid() {
    return h("ul", { class: "worlds" }, state.species.map(function (s) {
      var d = s.dragon;
      var body;
      if (!s.open) body = [h("span", { class: "emoji dim" }, "🔒"), h("b", null, s.world), h("small", { class: "muted" }, "Grow the dragon from the world before to open")];
      else if (!d) body = [h("span", { class: "emoji" }, "🥚"), h("b", null, s.world), h("small", null, s.name + " egg: " + (s.eggPrice ? "🪙 " + R.money(s.eggPrice) : "free"))];
      else body = [
        h("span", { class: "emoji" }, d.stage === "Egg" ? "🥚" : s.emoji),
        h("b", null, s.name),
        h("small", { class: "muted" }, s.world + " · " + (d.grown ? "Grown ⭐" : d.stage + " · Lv " + d.level)),
        d.grown ? bar(1, 1) : bar(d.xpIntoLevel, d.xpForNext),
      ];
      return h("li", null, h("button", {
        class: "world" + (s.open ? "" : " locked") + (d && d.grown ? " grown" : ""),
        disabled: !s.open,
        onclick: function () { view.open = s.id; render(); },
      }, body));
    }));
  }

  function dragonPanel(s) {
    var d = s.dragon;
    var back = h("button", { class: "link", onclick: function () { view.open = null; render(); } }, "← All worlds");
    if (!d)
      return h("section", { class: "panel center" }, back,
        h("div", { class: "big" }, "🥚"),
        h("h2", null, s.name + " egg"),
        h("p", { class: "muted" }, "From " + s.world + ". Buy the egg, then raise it to a fully grown dragon!"),
        h("button", { class: "btn", disabled: view.busy, onclick: function () { act("play", { action: "egg", species: s.id }); } },
          s.eggPrice ? "Buy egg · 🪙 " + R.money(s.eggPrice) : "Get your free egg"));
    var p = state.prices;
    return h("section", { class: "panel center" }, back,
      h("div", { class: "big" }, d.stage === "Egg" ? "🥚" : s.emoji),
      h("h2", null, s.name),
      h("p", { class: "muted" }, s.world + " · " + d.stage + " · Level " + d.level + " of 10"),
      d.grown ? h("p", { class: "good" }, "⭐ Fully grown!" + (s.id < 19 ? " The next world is open." : "")) : [bar(d.xpIntoLevel, d.xpForNext), h("p", { class: "small muted" }, d.xpIntoLevel + " / " + d.xpForNext + " XP to level " + (d.level + 1))],
      h("div", { class: "actions" },
        !d.grown && h("button", { class: "btn ghost", disabled: view.busy || d.trainReadyIn > 0, onclick: function () { act("play", { action: "train", species: s.id }); } },
          d.trainReadyIn > 0 ? "💪 Resting (" + d.trainReadyIn + "s)" : "💪 Train · free · +" + p.trainXp + " XP"),
        !d.grown && h("button", { class: "btn ghost", disabled: view.busy || state.silver < p.fruit, onclick: function () { act("play", { action: "fruit", species: s.id }); } },
          "🐉 Dragon fruit · 🪙 " + p.fruit + " · +" + p.fruitXp + " XP"),
        h("button", { class: "btn", disabled: view.busy, onclick: function () { act("play", { action: "rival", species: s.id }); } },
          "⚔️ Battle the " + s.world + " rival · win 🪙 " + s.rivalReward)));
  }

  function dragonSelect(id) {
    return h("select", { id: id }, myDragons().map(function (s) {
      return h("option", { value: String(s.id) }, s.emoji + " " + s.name + " (Lv " + s.dragon.level + ")");
    }));
  }

  function fightsPanel() {
    var friend = h("input", { id: "friend", placeholder: "Friend's username", maxlength: "16", autocapitalize: "off", spellcheck: "false", oninput: function (e) { form.friend = e.target.value; } });
    friend.value = form.friend;
    var pick = dragonSelect("send-dragon");
    return h("div", { class: "fights" },
      h("section", { class: "panel" },
        h("h2", null, "📨 Fight requests for you"),
        state.incoming.length === 0 ? h("p", { class: "muted" }, "None right now.") :
          state.incoming.map(function (f) {
            var sel = dragonSelect("acc-" + f.id);
            var sp = species(f.species);
            return h("div", { class: "request" },
              h("p", null, h("strong", null, f.from), " wants to battle with " + sp.emoji + " " + sp.name + "!"),
              h("div", { class: "row" }, sel,
                h("button", { class: "btn", disabled: view.busy, onclick: function () { act("fights/" + f.id, { accept: true, species: Number(sel.value) }); } }, "Fight!"),
                h("button", { class: "btn ghost", disabled: view.busy, onclick: function () { act("fights/" + f.id, { accept: false }); } }, "No thanks")));
          })),
      h("section", { class: "panel" },
        h("h2", null, "⚔️ Send a fight request"),
        h("p", { class: "muted small" }, "Type your friend's username. The winner gets 🪙 25, and the other player gets 🪙 5."),
        h("form", { class: "row", onsubmit: function (e) {
          e.preventDefault();
          act("fights", { to: form.friend.trim(), species: Number(pick.value) }).then(function (res) { if (res && res.message) { form.friend = ""; render(); } });
        } }, friend, pick, h("button", { class: "btn", type: "submit", disabled: view.busy }, "Send")),
        state.outgoing.length > 0 && h("p", { class: "muted small" }, "Waiting for: " + state.outgoing.map(function (f) { return f.to; }).join(", "))),
      h("section", { class: "panel" },
        h("h2", null, "📜 Recent fights"),
        state.history.length === 0 ? h("p", { class: "muted" }, "No fights yet.") :
          h("ul", { class: "history" }, state.history.map(function (f) {
            return h("li", null,
              f.status === "declined" ? "🙅 vs " + f.opponent + ": declined" : (f.youWon ? "🏆 Won" : "💤 Lost") + " vs " + f.opponent,
              f.battle && h("button", { class: "link", onclick: function () { showBattle(f.battle, f.youAre, null); } }, "Watch"));
          }))),
      h("button", { class: "link", onclick: refresh }, "🔄 Check for new requests"));
  }

  // ---- battle replay ---------------------------------------------------------

  function showBattle(battle, youAre, message) {
    view.battle = { b: battle, youAre: youAre, step: 0, hp: R.startHp(battle), max: R.startHp(battle), message: message, lines: [] };
    render();
    clearInterval(showBattle.t);
    showBattle.t = setInterval(function () {
      var v = view.battle;
      if (!v) return clearInterval(showBattle.t);
      var t = v.b.turns[v.step];
      if (!t) {
        clearInterval(showBattle.t);
        v.done = true;
        render();
        return;
      }
      v.hp = t.hp.slice();
      v.lines.unshift(R.turnText(t, names(v.b, v.youAre)));
      v.step++;
      render();
    }, 550);
  }

  /** "Your Sproutling", "Rival Sproutling" or "StormKid's Sproutling", so same-kind battles still make sense. */
  function names(b, youAre) {
    return b.fighters.map(function (f, i) {
      var n = state.species[f.species].name;
      if (i === youAre) return "Your " + n;
      return / rival$/.test(f.owner) ? "Rival " + n : f.owner + "'s " + n;
    });
  }

  function battleModal() {
    var v = view.battle;
    var b = v.b;
    var side = function (i) {
      var f = b.fighters[i];
      var sp = state.species[f.species];
      return h("div", { class: "fighter" + (v.done && b.winner === i ? " win" : "") },
        h("div", { class: "big" }, sp.emoji),
        h("b", null, sp.name + " · Lv " + f.level),
        h("small", { class: "muted" }, i === v.youAre ? "You" : f.owner),
        h("div", { class: "bar hp" }, h("i", { style: "width:" + R.percent(v.hp[i], v.max[i]) + "%" })),
        h("small", null, v.hp[i] + " HP"));
    };
    var close = function () { view.battle = null; clearInterval(showBattle.t); render(); };
    return h("div", { class: "modal", role: "dialog", "aria-label": "Battle" },
      h("div", { class: "panel battle" },
        h("div", { class: "vs" }, side(0), h("span", { class: "vs-text" }, "VS"), side(1)),
        h("ol", { class: "log" }, v.lines.slice(0, 4).map(function (l) { return h("li", null, l); })),
        v.done && h("p", { class: "result" + (b.winner === v.youAre ? " good" : "") }, v.message || (b.winner === v.youAre ? "🏆 You won!" : "💤 You lost this time.")),
        h("button", { class: v.done ? "btn" : "btn ghost", onclick: close }, v.done ? "OK" : "Skip")));
  }

  // ---- start -------------------------------------------------------------------

  refresh();
  setInterval(function () {
    // Look for new fight requests, but not while someone is typing or choosing.
    var typing = document.activeElement && document.activeElement.matches("input,select");
    if (state && !view.battle && !view.busy && view.tab === "fights" && !typing) refresh();
  }, 30000);
  setInterval(function () {
    // Count down training rests on screen.
    if (!state || view.battle) return;
    var changed = false;
    state.species.forEach(function (s) { if (s.dragon && s.dragon.trainReadyIn > 0) { s.dragon.trainReadyIn--; changed = true; } });
    if (changed && view.open !== null && !document.activeElement.matches("input,select")) render();
  }, 1000);
})();
