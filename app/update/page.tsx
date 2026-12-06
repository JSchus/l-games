import type { Metadata } from "next";
import { UpdateGame } from "./update-game";

export const metadata: Metadata = {
  title: "Suggest an update · L Games",
  description: "Ask for a new level, a fix or any other change to one of the games.",
  robots: { index: false, follow: false },
};

/** Public page (no sign-in): pick a game, pick a kind of change, then write directions or start from a suggestion. */
export default function UpdatePage() {
  return (
    <main className="create">
      <a href="/l-games" className="dim back">
        ← All games
      </a>
      <header>
        <div className="logo" aria-hidden>
          🛠️
        </div>
        <h1>Suggest an update</h1>
        <p className="dim">Pick a game, choose what to change, and write directions for how it should work.</p>
      </header>
      <UpdateGame />
    </main>
  );
}
