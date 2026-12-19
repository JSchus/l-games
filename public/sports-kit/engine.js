/*
 * Shared screens for the L Games team-sports games (Goal Rush, Gridiron
 * Legends). Everything that matters (coins, ratings, results, accounts)
 * happens on the server; this page shows it. Each game passes its own
 * settings to SportsKit.start().
 */
(function () {
  "use strict";

  var TACTIC_INFO = {
    attack: { emoji: "⚔️", label: "Attack", help: "Score more, but leave gaps at the back." },
    balanced: { emoji: "⚖️", label: "Balanced", help: "A bit of both." },
    defend: { emoji: "🛡️", label: "Defend", help: "Hard to score against, but you score less." },
  };

  function start(cfg) {
    var app = document.getElementById("app");
    var API = cfg.api;
    var ACCOUNT = "/l-games/api/rbb/";
    var state = null;
    var view = { tab: "team", auth: "signin", busy: false, toast: "", toastBad: false, tactic: "balanced", friendTeam: null, closed: "" };
    var form = { u: "", p: "", g: false, friend: "", look: "" };

    function h(tag, attrs) {
      var el = document.createElement(tag);
      if (attrs)
        Object.keys(attrs).forEach(function (k) {
          var v = attrs[k];
          if (v === undefined || v === null || v === false) return;
          if (k === "class") el.className = v;
          else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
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
    function money(n) { return Math.round(n).toLocaleString("en-US"); }
    function pct(part, whole) { return Math.max(0, Math.min(100, Math.round((part / whole) * 100))); }

    function call(url, body) {
      return fetch(url, {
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
      toast.t = setTimeout(function () { view.toast = ""; render(); }, 4000);
    }

    function refresh() {
      return call(API + "state").then(
        function (s) { state = s; render(); },
        function (err) {
          if (err.status === 401) state = null;
          else if (err.status === 503) view.closed = err.message;
          else toast(err.message, true);
          render();
        },
      );
    }

    function act(url, body) {
      if (view.busy) return Promise.resolve();
      view.busy = true;
      render();
      return call(url, body).then(
        function (res) {
          view.busy = false;
          if (res.state) state = res.state;
          if (res.match) showMatch(res.match, res.youAre || 0, res.message);
          else if (res.message) toast(res.message);
          else render();
          return res;
        },
        function (err) {
          view.busy = false;
          if (err.status === 401) state = null;
          toast(err.message, true);
        },
      );
    }

    // ---- screens -------------------------------------------------------------

    function render() {
      app.textContent = "";
      if (view.closed) app.appendChild(h("main", { class: "wrap center" }, h("div", { class: "big" }, cfg.emoji), h("h1", null, cfg.name), h("p", { class: "muted" }, view.closed), h("a", { class: "btn ghost", href: "/l-games" }, "← All games")));
      else if (!state) app.appendChild(authScreen());
      else app.appendChild(gameScreen());
      if (view.match) app.appendChild(matchModal());
      if (view.toast) app.appendChild(h("div", { class: "toast" + (view.toastBad ? " bad" : ""), role: "status" }, view.toast));
    }

    function authScreen() {
      var isNew = view.auth === "signup";
      var user = h("input", { id: "u", autocomplete: "username", maxlength: "16", placeholder: "e.g. GoalMachine7", autocapitalize: "off", spellcheck: "false", oninput: function (e) { form.u = e.target.value; } });
      var pass = h("input", { id: "p", type: "password", autocomplete: isNew ? "new-password" : "current-password", maxlength: "72", oninput: function (e) { form.p = e.target.value; } });
      var grown = h("input", { id: "g", type: "checkbox", onchange: function (e) { form.g = e.target.checked; } });
      user.value = form.u;
      pass.value = form.p;
      grown.checked = form.g;
      function submit(e) {
        e.preventDefault();
        var body = { username: form.u.trim(), password: form.p };
        if (isNew) body.grownUp = form.g;
        act(ACCOUNT + (isNew ? "signup" : "login"), body).then(function (res) {
          if (res && res.ok) { form.p = ""; refresh(); }
        });
      }
      return h("main", { class: "wrap auth" },
        h("a", { class: "back muted", href: "/l-games" }, "← All games"),
        h("header", { class: "center" }, h("div", { class: "big" }, cfg.emoji), h("h1", null, cfg.name), h("p", { class: "muted" }, cfg.tagline)),
        h("div", { class: "tabs" },
          h("button", { class: !isNew ? "on" : "", onclick: function () { view.auth = "signin"; render(); } }, "Sign in"),
          h("button", { class: isNew ? "on" : "", onclick: function () { view.auth = "signup"; render(); } }, "New player")),
        h("form", { class: "panel", onsubmit: submit },
          h("label", { for: "u" }, "Username"), user,
          isNew && h("p", { class: "hint" }, "Make one up: 3–16 letters, numbers or _. Never use your real name!"),
          h("label", { for: "p" }, "Password"), pass,
          isNew && h("p", { class: "hint" }, "At least 6 letters. Write it down somewhere safe: we can't reset it."),
          isNew && h("label", { class: "check" }, grown, " A grown-up said I can make an account"),
          h("button", { class: "btn", type: "submit", disabled: view.busy }, view.busy ? "…" : isNew ? "Make my account" : "Sign in")),
        h("p", { class: "muted small center" }, "One L Games account works in every game with accounts (Raise, Buy, Battle, Goal Rush and Gridiron Legends). It only has your username and password: no email, no real name."));
    }

    function gameScreen() {
      var tabs = [["team", "👕 Team"], ["season", "🏆 Season"], ["market", "✍️ Market"], ["friends", "🤝 Friends" + (state.incoming.length ? " (" + state.incoming.length + ")" : "")]];
      var body = view.tab === "team" ? teamPanel() : view.tab === "season" ? seasonPanel() : view.tab === "market" ? marketPanel() : friendsPanel();
      return h("main", { class: "wrap" },
        h("header", { class: "top" },
          h("a", { class: "muted", href: "/l-games" }, "←"),
          h("h1", null, cfg.emoji + " " + cfg.name),
          h("span", { class: "pill" }, "🪙 " + money(state.coins)),
          h("button", { class: "link", onclick: function () { act(ACCOUNT + "logout", {}).then(function () { state = null; view.auth = "signin"; view.tab = "team"; form.u = form.p = form.friend = form.look = ""; view.friendTeam = null; render(); }); } }, "Sign out")),
        h("p", { class: "muted small" }, "Signed in as ", h("strong", null, state.username), " · ", state.team.name),
        h("div", { class: "tabs" }, tabs.map(function (t) {
          return h("button", { class: view.tab === t[0] ? "on" : "", onclick: function () { view.tab = t[0]; refresh(); } }, t[1]);
        })),
        body);
    }

    function ratingBar(r) { return h("div", { class: "bar" }, h("i", { style: "width:" + pct(r - 30, 69) + "%" })); }

    function teamCard(t, trainable) {
      return h("section", { class: "panel" },
        h("div", { class: "team-head" },
          h("div", null, h("h2", null, t.name), h("p", { class: "muted small" }, (t.owner ? t.owner + " · " : "") + "Season " + t.season + " · " + t.wins + " W – " + t.losses + " L · " + "🏆 ".repeat(Math.min(t.trophies, 5)) + (t.trophies ? t.trophies + " trophies" : "no trophies yet"))),
          h("div", { class: "ovr" }, h("b", null, String(t.rating)), h("small", null, "overall"))),
        trainable && h("div", { class: "sides" },
          h("div", null, h("small", null, "⚔️ " + cfg.attackWord + " " + t.attack), ratingBar(t.attack)),
          h("div", null, h("small", null, "🛡️ Defense " + t.defense), ratingBar(t.defense))),
        h("ul", { class: "roster" }, t.players.map(function (p) {
          return h("li", null,
            h("span", { class: "pos", title: p.label }, p.position),
            h("span", { class: "name" }, p.name),
            h("span", { class: "rating" }, String(p.rating)),
            trainable && (p.trainCost === null
              ? h("span", { class: "muted small" }, "MAX")
              : h("button", { class: "btn ghost small-btn", disabled: view.busy || state.coins < p.trainCost, onclick: function () { act(API + "play", { action: "train", slot: p.slot }); } }, "💪 +2 · 🪙 " + p.trainCost)));
        })),
        trainable && h("p", { class: "muted small" }, "Training makes a player 2 better. Better players cost more to train."));
    }

    function teamPanel() { return teamCard(state.team, true); }

    function tacticPicker() {
      return h("div", { class: "tactics" }, state.tactics.map(function (t) {
        var info = TACTIC_INFO[t];
        return h("button", { class: "choice" + (view.tactic === t ? " on" : ""), "aria-pressed": view.tactic === t ? "true" : "false", onclick: function () { view.tactic = t; render(); } },
          h("b", null, info.emoji + " " + info.label), h("small", null, info.help));
      }));
    }

    function seasonPanel() {
      var s = state.season;
      var next = s.matches[s.stage];
      return h("div", { class: "stack" },
        h("section", { class: "panel" },
          h("h2", null, "Season " + s.number),
          h("p", { class: "muted small" }, "Win 7 matches in a row to reach The Final. Win The Final for a trophy, then a new season starts with tougher teams. Lose, and you can try that match again."),
          h("ol", { class: "ladder" }, s.matches.map(function (m) {
            return h("li", { class: m.done ? "done" : m.next ? "next" : "" },
              h("span", null, m.done ? "✅" : m.next ? "▶️" : "🔒"),
              h("span", { class: "grow" }, m.title + ": " + m.opponent),
              h("span", { class: "muted small" }, "rating " + m.rating));
          }))),
        h("section", { class: "panel" },
          h("h2", null, (next.title === "The Final" ? "🏆 " : "") + next.title + ": vs " + next.opponent),
          h("p", { class: "muted small" }, "Them: rating " + next.rating + " · You: " + state.team.rating + " · Win: 🪙 " + next.reward),
          h("p", null, "Pick your tactic:"),
          tacticPicker(),
          h("button", { class: "btn", disabled: view.busy, onclick: function () { act(API + "play", { action: "match", tactic: view.tactic }); } }, cfg.playWord)));
    }

    function marketPanel() {
      return h("section", { class: "panel" },
        h("h2", null, "✍️ Sign new players"),
        h("p", { class: "muted small" }, "A new player takes the place of your weakest player in that position. After you sign someone, new players arrive."),
        h("ul", { class: "offers" }, state.offers.map(function (o) {
          var better = !o.replaces || o.rating > o.replaces.rating;
          return h("li", null,
            h("div", { class: "grow" },
              h("b", null, o.name), h("span", { class: "pos" }, o.position), h("span", { class: "rating" }, String(o.rating)),
              h("p", { class: "small " + (better ? "muted" : "warn") }, o.replaces ? (better ? "Replaces " : "⚠️ Weaker than ") + o.replaces.name + " (" + o.replaces.rating + ")" : o.label)),
            h("button", { class: "btn", disabled: view.busy || state.coins < o.price, onclick: function () { act(API + "play", { action: "sign", offer: o.index, version: state.marketVersion }); } }, "Sign · 🪙 " + money(o.price)));
        })));
    }

    function friendsPanel() {
      var look = h("input", { placeholder: "Friend's username", maxlength: "16", autocapitalize: "off", spellcheck: "false", oninput: function (e) { form.look = e.target.value; } });
      look.value = form.look;
      return h("div", { class: "stack" },
        h("section", { class: "panel" },
          h("h2", null, "📨 Challenges for you"),
          state.incoming.length === 0 ? h("p", { class: "muted" }, "None right now.") : [
            h("p", { class: "small" }, "Pick your tactic, then accept:"), tacticPicker(),
            state.incoming.map(function (c) {
              return h("div", { class: "request" },
                h("p", null, h("strong", null, c.from), " challenged you to a game!"),
                h("div", { class: "row" },
                  h("button", { class: "btn", disabled: view.busy, onclick: function () { act(API + "challenges/" + c.id, { accept: true, tactic: view.tactic }); } }, cfg.playWord),
                  h("button", { class: "btn ghost", disabled: view.busy, onclick: function () { act(API + "challenges/" + c.id, { accept: false }); } }, "No thanks")));
            })]),
        h("section", { class: "panel" },
          h("h2", null, "🔎 See a friend's team"),
          h("p", { class: "muted small" }, "Type a friend's username to see their team, then challenge them. Win: 🪙 50. Lose: 🪙 10."),
          h("form", { class: "row", onsubmit: function (e) {
            e.preventDefault();
            call(API + "team?u=" + encodeURIComponent(form.look.trim())).then(function (t) { view.friendTeam = t; render(); }, function (err) { view.friendTeam = null; toast(err.message, true); });
          } }, look, h("button", { class: "btn ghost", type: "submit" }, "Look")),
          view.friendTeam && [
            teamCard(view.friendTeam, false),
            h("p", null, "Your tactic for this challenge:"), tacticPicker(),
            h("button", { class: "btn", disabled: view.busy, onclick: function () { act(API + "challenges", { to: view.friendTeam.owner, tactic: view.tactic }); } }, "⚔️ Challenge " + view.friendTeam.owner)],
          state.outgoing.length > 0 && h("p", { class: "muted small" }, "Waiting for: " + state.outgoing.map(function (c) { return c.to; }).join(", "))),
        h("section", { class: "panel" },
          h("h2", null, "📜 Recent games with friends"),
          state.history.length === 0 ? h("p", { class: "muted" }, "None yet.") :
            h("ul", { class: "history" }, state.history.map(function (c) {
              return h("li", null,
                c.status === "declined" ? "🙅 vs " + c.opponent + ": declined" : (c.youWon ? "🏆 Won" : "💤 Lost") + " vs " + c.opponent + (c.match ? " (" + c.match.score[c.youAre] + "–" + c.match.score[1 - c.youAre] + ")" : ""),
                c.match && h("button", { class: "link", onclick: function () { showMatch(c.match, c.youAre, null); } }, "Watch"));
            }))),
        h("button", { class: "link", onclick: refresh }, "🔄 Check for new challenges"));
    }

    // ---- match replay ------------------------------------------------------------

    function showMatch(m, youAre, message) {
      view.match = { m: m, youAre: youAre, shown: 0, message: message };
      render();
      clearInterval(showMatch.t);
      showMatch.t = setInterval(function () {
        var v = view.match;
        if (!v) return clearInterval(showMatch.t);
        if (v.shown >= v.m.events.length) { clearInterval(showMatch.t); v.done = true; render(); return; }
        v.shown++;
        render();
      }, 800);
    }

    function matchModal() {
      var v = view.match;
      var m = v.m;
      var last = v.m.events[v.shown - 1];
      var score = v.done ? m.score : last ? last.score : [0, 0];
      var lines = m.events.slice(0, v.shown).reverse().slice(0, 5);
      var close = function () { view.match = null; clearInterval(showMatch.t); render(); };
      return h("div", { class: "modal", role: "dialog", "aria-label": "Match" },
        h("div", { class: "panel match" },
          h("div", { class: "scoreboard" },
            h("div", { class: v.done && m.winner === 0 ? "win" : "" }, h("small", null, v.youAre === 0 ? "You" : "Them"), h("b", null, m.names[0])),
            h("div", { class: "score" }, score[0] + " – " + score[1]),
            h("div", { class: v.done && m.winner === 1 ? "win" : "" }, h("small", null, v.youAre === 1 ? "You" : "Them"), h("b", null, m.names[1]))),
          v.done && m.extra && h("p", { class: "center muted small" }, m.extra),
          h("ol", { class: "log" }, lines.map(function (e) { return h("li", null, h("span", { class: "when" }, e.when), " ", (e.team === v.youAre ? "🟢 " : "🔴 ") + e.text); })),
          !v.done && lines.length === 0 && h("p", { class: "center muted" }, cfg.kickoff),
          v.done && h("p", { class: "result" + (m.winner === v.youAre ? " good" : "") }, v.message || (m.winner === v.youAre ? "🏆 You won!" : "💤 You lost this time.")),
          h("button", { class: v.done ? "btn" : "btn ghost", onclick: close }, v.done ? "OK" : "Skip")));
    }

    refresh();
    setInterval(function () {
      var typing = document.activeElement && document.activeElement.matches("input,select");
      if (state && !view.match && !view.busy && view.tab === "friends" && !typing) refresh();
    }, 30000);
  }

  window.SportsKit = { start: start, TACTIC_INFO: TACTIC_INFO };
})();
