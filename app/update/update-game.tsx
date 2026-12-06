"use client";

import { useEffect, useState } from "react";
import { GAMES } from "@/lib/games";
import { DIRECTION_PROMPTS, MAX_DIRECTIONS, SUGGESTIONS, UPDATE_KINDS, updateKind } from "@/lib/updates";
import { LessonCard, countVisit, deviceId } from "../create/shared";

type Status = "idle" | "sending" | "sent";

export function UpdateGame() {
  const [visit, setVisit] = useState(0);
  const [open, setOpen] = useState<boolean | null>(null);
  const [step, setStep] = useState(0);
  const [game, setGame] = useState("");
  const [kind, setKind] = useState("");
  const [directions, setDirections] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    setVisit(countVisit());
    // A game can link straight here: /l-games/update?game=monster-packs
    const pre = new URLSearchParams(location.search).get("game");
    if (pre && GAMES.some((g) => g.slug === pre)) {
      setGame(pre);
      setStep(1);
    }
    fetch("/l-games/api/updates")
      .then((r) => r.json())
      .then((b: { open?: boolean }) => setOpen(!!b.open))
      .catch(() => setOpen(false));
  }, []);

  const picked = GAMES.find((g) => g.slug === game);
  const tip = kind ? updateKind(kind)?.tip : undefined;
  const ideas = SUGGESTIONS[game] ?? [];
  const long = directions.trim().length >= 20;

  async function send() {
    setError("");
    setStatus("sending");
    try {
      const res = await fetch("/l-games/api/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game, kind, directions, website, device: deviceId() }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Sorry, it didn't send.");
      setStatus("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sorry, it didn't send.");
      setStatus("idle");
    }
  }

  function startOver() {
    setGame("");
    setKind("");
    setDirections("");
    setStep(0);
    setStatus("idle");
  }

  /** Tapping a suggestion puts it in the box (or adds it on a new line), ready to change. */
  function addSuggestion(text: string) {
    setDirections((d) => (d.trim() ? `${d.trim()}\n${text}` : text).slice(0, MAX_DIRECTIONS));
  }

  return (
    <>
      {visit > 0 && <LessonCard visit={visit} />}

      <section className="panel" aria-live="polite">
        {status === "sent" ? (
          <div className="done">
            <div className="big" aria-hidden>
              🎉
            </div>
            <h2>Your update idea is sent!</h2>
            <p>A grown-up will read it and see about adding it to {picked?.title ?? "the game"}.</p>
            <div className="row">
              <button type="button" className="btn" onClick={startOver}>
                Suggest another update
              </button>
              <a className="btn ghost" href="/l-games">
                Back to the games
              </a>
            </div>
          </div>
        ) : step === 0 ? (
          <>
            <p className="dim">Step 1 of 3</p>
            <h2>Which game?</h2>
            <div className="choices">
              {GAMES.map((g) => (
                <button
                  key={g.slug}
                  type="button"
                  className={`choice${game === g.slug ? " on" : ""}`}
                  aria-pressed={game === g.slug}
                  onClick={() => setGame(g.slug)}
                >
                  <span aria-hidden>{g.emoji}</span> {g.title}
                </button>
              ))}
            </div>
            <div className="row">
              <button type="button" className="btn" disabled={!game} onClick={() => setStep(1)}>
                Next →
              </button>
            </div>
          </>
        ) : step === 1 ? (
          <>
            <p className="dim">Step 2 of 3 · {picked?.emoji} {picked?.title}</p>
            <h2>What kind of update?</h2>
            <div className="choices">
              {UPDATE_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`choice${kind === k.id ? " on" : ""}`}
                  aria-pressed={kind === k.id}
                  onClick={() => setKind(k.id)}
                >
                  <span aria-hidden>{k.emoji}</span> {k.label}
                </button>
              ))}
            </div>
            {tip && <p className="tip">💡 {tip}</p>}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setStep(0)}>
                ← Back
              </button>
              <button type="button" className="btn" disabled={!kind} onClick={() => setStep(2)}>
                Next →
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="dim">
              Last step · {picked?.emoji} {picked?.title} · {updateKind(kind)?.label}
            </p>
            <h2>Write your directions</h2>
            {ideas.length > 0 && (
              <div className="suggestions">
                <p className="dim small">Need an idea? Tap one to start from it, then change it however you like:</p>
                <div className="chips">
                  {ideas.map((s) => (
                    <button key={s} type="button" className="chip" onClick={() => addSuggestion(s)}>
                      + {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="tip">
              <p>✏️ Good directions answer:</p>
              <ul className="prompts">
                {DIRECTION_PROMPTS.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
            <label className="field">
              <span>Your directions</span>
              <textarea
                value={directions}
                maxLength={MAX_DIRECTIONS}
                rows={7}
                onChange={(e) => setDirections(e.target.value)}
                placeholder="e.g. Add a lava track to Race & Stream. Halfway round there's a jump over the lava. If you land it you get a speed boost…"
              />
              <small className="dim">
                {directions.length}/{MAX_DIRECTIONS}. Don&apos;t write your name, school or address.
              </small>
            </label>
            {/* A trap for robots: hidden from people, so only robots fill it in. */}
            <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
            {open === false && <p className="tip">📮 The update box opens soon. You can still practise writing directions!</p>}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setStep(1)}>
                ← Back
              </button>
              <button type="button" className="btn" disabled={!long || status === "sending" || open === false} onClick={send}>
                {status === "sending" ? "Sending…" : "Send my update 🚀"}
              </button>
            </div>
            {directions.trim().length > 0 && !long && <p className="dim">Write a little more to send it (at least 20 letters).</p>}
          </>
        )}
      </section>
    </>
  );
}
