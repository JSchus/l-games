"use client";

import { useEffect, useState } from "react";
import { MAX_DESCRIPTION, MAX_TITLE, QUESTIONS, choice, summary, type Question } from "@/lib/ideas";
import { LessonCard, countVisit, deviceId } from "./shared";

type Answers = Partial<Record<Question["id"], string>>;
type Status = "idle" | "sending" | "sent";

export function CreateGame() {
  const [visit, setVisit] = useState(0);
  const [open, setOpen] = useState<boolean | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    setVisit(countVisit());
    fetch("/l-games/api/ideas")
      .then((r) => r.json())
      .then((b: { open?: boolean }) => setOpen(!!b.open))
      .catch(() => setOpen(false));
  }, []);

  const question = QUESTIONS[step];
  const picked = question ? answers[question.id] : undefined;
  const tip = question && picked ? choice(question.id, picked)?.tip : undefined;
  const complete = QUESTIONS.every((q) => answers[q.id]);

  async function send() {
    setError("");
    setStatus("sending");
    try {
      const res = await fetch("/l-games/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...answers, title, description, website, device: deviceId() }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(res.status === 400 ? "Please check your answers and try again." : (body.error ?? "Sorry, it didn't send."));
      setStatus("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sorry, it didn't send.");
      setStatus("idle");
    }
  }

  function startOver() {
    setAnswers({});
    setTitle("");
    setDescription("");
    setStep(0);
    setStatus("idle");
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
            <h2>Your idea is sent!</h2>
            <p>A grown-up will read it and see about building it. Come back next time for a new game-design lesson.</p>
            <div className="row">
              <button type="button" className="btn" onClick={startOver}>
                Make another game
              </button>
              <a className="btn ghost" href="/l-games">
                Back to the games
              </a>
            </div>
          </div>
        ) : question ? (
          <>
            <p className="dim">
              Question {step + 1} of {QUESTIONS.length}
            </p>
            <h2>{question.ask}</h2>
            <div className="choices">
              {question.choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`choice${picked === c.id ? " on" : ""}`}
                  aria-pressed={picked === c.id}
                  onClick={() => setAnswers((a) => ({ ...a, [question.id]: c.id }))}
                >
                  <span aria-hidden>{c.emoji}</span> {c.label}
                </button>
              ))}
            </div>
            {tip && <p className="tip">💡 {tip}</p>}
            <div className="row">
              {step > 0 && (
                <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>
                  ← Back
                </button>
              )}
              <button type="button" className="btn" disabled={!picked} onClick={() => setStep(step + 1)}>
                Next →
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="dim">Last step</p>
            <h2>Describe your game</h2>
            {complete && <p className="tip">🎮 So far: {summary(answers as Record<Question["id"], string>)}</p>}
            <label className="field">
              <span>Game name (you can make one up later)</span>
              <input value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Dragon Drift" />
            </label>
            <label className="field">
              <span>What happens in your game? What does the player do?</span>
              <textarea
                value={description}
                maxLength={MAX_DESCRIPTION}
                rows={6}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. You ride a dragon through a canyon, dodging rocks and collecting gems to buy new dragons…"
              />
              <small className="dim">
                {description.length}/{MAX_DESCRIPTION}. Don&apos;t write your name, school or address.
              </small>
            </label>
            {/* A trap for robots: hidden from people, so only robots fill it in. */}
            <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
            {open === false && <p className="tip">📮 The idea box opens soon. You can still practise designing!</p>}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>
                ← Back
              </button>
              <button
                type="button"
                className="btn"
                disabled={!complete || description.trim().length < 20 || status === "sending" || open === false}
                onClick={send}
              >
                {status === "sending" ? "Sending…" : "Send my idea 🚀"}
              </button>
            </div>
            {description.trim().length > 0 && description.trim().length < 20 && <p className="dim">Write a little more to send it (at least 20 letters).</p>}
          </>
        )}
      </section>
    </>
  );
}
