/*
 * Raise, Buy, Battle: small helpers for showing things. The real rules
 * (silver, XP, battles) live on the server in lib/dragons.ts.
 */
(function (root) {
  "use strict";

  /** "1,234" */
  function money(n) {
    return Math.round(n).toLocaleString("en-US");
  }

  /** Percent (0–100) for a bar. */
  function percent(part, whole) {
    if (!whole) return 100;
    return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
  }

  /** One line of battle commentary. */
  function turnText(turn, names) {
    var who = names[turn.attacker];
    var target = names[1 - turn.attacker].replace(/^Your /, "your ");
    return turn.move === "breath"
      ? who + " uses Dragon Breath on " + target + " for " + turn.damage + "! 🔥"
      : who + " bites " + target + " for " + turn.damage + "!";
  }

  /** Starting health for each side, worked out from the first turn. */
  function startHp(battle) {
    var first = battle.turns[0];
    if (!first) return [1, 1];
    var hp = first.hp.slice();
    hp[1 - first.attacker] += first.damage;
    // The other side's start is its health before it was first hit.
    var other = first.attacker;
    for (var i = 0; i < battle.turns.length; i++) {
      var t = battle.turns[i];
      if (t.attacker !== other) {
        hp[other] = t.hp[other] + t.damage;
        break;
      }
    }
    return hp;
  }

  var api = { money: money, percent: percent, turnText: turnText, startHp: startHp };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RBB = api;
})(this);
