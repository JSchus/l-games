import type { Metadata } from "next";
import { cookies } from "next/headers";
import { INBOX_COOKIE, inboxItems, inboxReady, validSession } from "@/lib/inbox";
import { InboxList, InboxLogin } from "./inbox-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inbox · L Games", robots: { index: false, follow: false } };

/** The reviewers' inbox: every game idea and update request, behind a password. */
export default async function InboxPage() {
  const ready = inboxReady();
  const unlocked = ready && validSession((await cookies()).get(INBOX_COOKIE)?.value);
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
      {!ready ? (
        <section className="panel">
          <h2>Not set up yet</h2>
          <p>The inbox opens once a password is added in Vercel (setting INBOX_PASSWORD on the l-games project).</p>
        </section>
      ) : unlocked ? (
        <InboxList items={await inboxItems()} />
      ) : (
        <InboxLogin />
      )}
    </main>
  );
}
