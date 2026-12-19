"use client";

import { useState } from "react";
import { GAMES } from "@/lib/games";
import type { InboxItems, Status } from "@/lib/inbox";
import { updateKind } from "@/lib/updates";

const STATUS_LABELS: Record<Status, string> = { new: "🆕 New", planned: "📋 Planned", built: "✅ Built", skipped: "🚫 Skipped" };
const STATUS_ORDER: Status[] = ["new", "planned", "built", "skipped"];

/** Dates in Chicago time, e.g. "Dec 17, 5:08 PM". */
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function InboxLogin() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/l-games/api/inbox/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    if (res.ok) location.reload();
    else {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work.");
      setBusy(false);
    }
  }
  return (
    <form className="panel" onSubmit={unlock}>
      <h2>🔒 Locked</h2>
      <label className="field">
        <span>Inbox password</span>
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="btn" type="submit" disabled={busy || !password}>
          {busy ? "…" : "Unlock"}
        </button>
      </div>
    </form>
  );
}

type Tab = "ideas" | "updates";

export function InboxList({ items }: { items: InboxItems }) {
  const [tab, setTab] = useState<Tab>("ideas");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [status, setStatusMap] = useState<Record<string, Status>>(() =>
    Object.fromEntries([...items.ideas, ...items.updates].map((i) => [i.id, i.status])),
  );
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");

  async function change(type: "idea" | "update", id: string, next: Status) {
    const before = status[id]!;
    setStatusMap((s) => ({ ...s, [id]: next }));
    const res = await fetch("/l-games/api/inbox/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id, status: next }) });
    if (!res.ok) {
      setStatusMap((s) => ({ ...s, [id]: before }));
      setError(res.status === 401 ? "Your inbox sign-in ran out. Reload the page." : "That didn't save. Try again.");
    }
  }

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(""), 2500);
    } catch {
      setError("Couldn't copy. Select the text and copy it instead.");
    }
  }

  const count = (list: { id: string }[]) => list.filter((i) => status[i.id] === "new").length;
  const shown = <T extends { id: string }>(list: T[]) => list.filter((i) => filter === "all" || status[i.id] === filter);

  const statusRow = (type: "idea" | "update", id: string) => (
    <div className="chips">
      {STATUS_ORDER.map((s) => (
        <button key={s} type="button" className={`chip${status[id] === s ? " on" : ""}`} aria-pressed={status[id] === s} onClick={() => change(type, id, s)}>
          {STATUS_LABELS[s]}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <div className="row tabs-row">
        <button type="button" className={`btn${tab === "ideas" ? "" : " ghost"}`} onClick={() => setTab("ideas")}>
          🎨 New games ({items.ideas.length}
          {count(items.ideas) ? `, ${count(items.ideas)} new` : ""})
        </button>
        <button type="button" className={`btn${tab === "updates" ? "" : " ghost"}`} onClick={() => setTab("updates")}>
          🛠️ Updates ({items.updates.length}
          {count(items.updates) ? `, ${count(items.updates)} new` : ""})
        </button>
      </div>
      <div className="chips">
        {(["all", ...STATUS_ORDER] as const).map((s) => (
          <button key={s} type="button" className={`chip${filter === s ? " on" : ""}`} onClick={() => setFilter(s)}>
            {s === "all" ? "Show all" : STATUS_LABELS[s]}
          </button>
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {tab === "ideas"
        ? shown(items.ideas).map((i) => (
            <article key={i.id} className="panel item">
              <p className="dim small">
                {when(i.createdAt)} · device {i.device}
              </p>
              <h2>{i.title}</h2>
              <p className="small">{i.copy.split("\n").filter((l) => /^(Kind of game|How you win|What makes it hard|What you earn):/.test(l)).join(" · ")}</p>
              <p className="desc">{i.description}</p>
              {statusRow("idea", i.id)}
              <button type="button" className="link" onClick={() => copy(i.id, i.copy)}>
                {copied === i.id ? "✅ Copied! Paste it into a Claude chat." : "📋 Copy for Claude"}
              </button>
            </article>
          ))
        : shown(items.updates).map((u) => {
            const game = GAMES.find((g) => g.slug === u.game);
            const kind = updateKind(u.kind);
            return (
              <article key={u.id} className="panel item">
                <p className="dim small">
                  {when(u.createdAt)} · device {u.device}
                </p>
                <h2>
                  {game ? `${game.emoji} ${game.title}` : u.game}: {kind ? `${kind.emoji} ${kind.label}` : u.kind}
                </h2>
                <p className="desc">{u.directions}</p>
                {statusRow("update", u.id)}
                <button type="button" className="link" onClick={() => copy(u.id, u.copy)}>
                  {copied === u.id ? "✅ Copied! Paste it into a Claude chat." : "📋 Copy for Claude"}
                </button>
              </article>
            );
          })}
      {(tab === "ideas" ? shown(items.ideas) : shown(items.updates)).length === 0 && <p className="dim center">Nothing here.</p>}

      <button
        type="button"
        className="link"
        onClick={async () => {
          await fetch("/l-games/api/inbox/logout", { method: "POST" });
          location.reload();
        }}
      >
        🔒 Lock the inbox
      </button>
    </>
  );
}
