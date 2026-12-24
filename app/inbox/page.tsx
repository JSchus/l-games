import type { Metadata } from "next";
import { cookies } from "next/headers";
import { INBOX_COOKIE, MIN_PASSWORD, inboxItems, inboxProblem, validSession } from "@/lib/inbox";
import { InboxList, InboxLogin } from "./inbox-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inbox · L Games", robots: { index: false, follow: false } };

/** The reviewers' inbox: every game idea and update request, behind a password. */
export default async function InboxPage() {
  const problem = inboxProblem();
  const unlocked = !problem && validSession((await cookies()).get(INBOX_COOKIE)?.value);
  return (
    <main className="create inbox">
      <a href="/l-games" className="dim back">
        ← All games
      </a>
      <header>
        <div className="logo" aria-hidden>
          📬
        </div>
        <h1>Inbox</h1>
        <p className="dim">Every game idea and update sent in, newest first.</p>
      </header>
      {problem ? (
        <section className="panel">
          <h2>Not set up yet</h2>
          <p>
            {problem === "short-password"
              ? `The inbox password in Vercel (INBOX_PASSWORD on the l-games project) is too short. Make it at least ${MIN_PASSWORD} characters, then redeploy.`
              : problem === "no-database"
                ? "The inbox needs the database connected to the l-games project."
                : "The inbox opens once a password is added in Vercel (setting INBOX_PASSWORD on the l-games project)."}
          </p>
        </section>
      ) : unlocked ? (
        <InboxList items={await inboxItems()} />
      ) : (
        <InboxLogin />
      )}
    </main>
  );
}
