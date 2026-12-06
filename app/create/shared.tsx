"use client";

import { LESSONS, isReview, learnedBefore, lessonNumber } from "@/lib/lessons";

/* Pieces shared by "Create a new game" and "Suggest an update". */

// Saved on this device only. The device id is shared with the games (same key Monster Packs uses).
// Visits count across "Create a new game" and "Suggest an update", so every visit to either unlocks the next lesson.
const VISITS_KEY = "l-games:create:visits";
const COUNTED_KEY = "l-games:create:counted";
const DEVICE_KEY = "logans-games:device";

function storage<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Count one visit per browser tab session, so a refresh doesn't skip a lesson. */
export function countVisit(): number {
  return storage(() => {
    const visits = Number(localStorage.getItem(VISITS_KEY) ?? "0") || 0;
    if (sessionStorage.getItem(COUNTED_KEY)) return Math.max(1, visits);
    localStorage.setItem(VISITS_KEY, String(visits + 1));
    sessionStorage.setItem(COUNTED_KEY, "1");
    return visits + 1;
  }, 1);
}

export function deviceId(): string {
  return storage(() => {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  }, crypto.randomUUID());
}

export function LessonCard({ visit }: { visit: number }) {
  const n = lessonNumber(visit);
  const lesson = LESSONS[n - 1]!;
  const learned = learnedBefore(visit);
  return (
    <section className="lesson">
      <p className="dim">
        {isReview(visit) ? "Review" : "New lesson"} · {n} of {LESSONS.length}
      </p>
      <h2>📘 {lesson.title}</h2>
      <p>{lesson.text}</p>
      <p className="tip">✏️ Try it: {lesson.tryIt}</p>
      {learned.length > 0 && (
        <details>
          <summary>Lessons you&apos;ve learned ({learned.length})</summary>
          <ol>
            {learned.map((i) => {
              const l = LESSONS[i - 1]!;
              return (
                <li key={i} value={i}>
                  <strong>{l.title}:</strong> {l.text}
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {!isReview(visit) && n < LESSONS.length && <p className="dim small">Come back next time to unlock lesson {n + 1}.</p>}
    </section>
  );
}
