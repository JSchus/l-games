import "server-only";
import { z } from "zod";

/**
 * Server settings, checked the first time they're used (so `next build`
 * works without secrets). Without STRIPE_SECRET_KEY and DATABASE_URL the
 * store simply shows "opening soon"; without RESEND_API_KEY or DATABASE_URL
 * the idea box says "opening soon". The games work either way.
 */
/** Everyone who gets an email for each new game idea (unless IDEAS_EMAIL_TO says otherwise). */
export const DEFAULT_IDEA_REVIEWERS = ["info@companychicago.com", "jeff@jeffschuster.com", "jeffsgotmilk@gmail.com"];

const schema = z.object({
  /** Postgres (Neon) for store purchases and the game-idea log. */
  DATABASE_URL: z.string().url().optional(),
  /** Stripe secret key (sk_test_… or sk_live_…). Unset = store closed. Never print it. */
  STRIPE_SECRET_KEY: z.string().optional(),
  /** The public address players use; Stripe sends them back here after paying. */
  SITE_URL: z.string().url().default("https://schuster.me"),
  /** Resend API key for emailing game ideas. Unset = ideas aren't emailed. Never print it. */
  RESEND_API_KEY: z.string().optional(),
  /** Sender of the idea emails; must be on a domain verified in Resend. */
  IDEAS_EMAIL_FROM: z.string().default("L Games <ideas@mail.schuster.me>"),
  /** Password for the reviewers' inbox page (/l-games/inbox). Unset = the inbox stays locked. Never print it. */
  // Not length-checked here: a too-short password must only keep the inbox locked, never break other pages (see lib/inbox.ts).
  INBOX_PASSWORD: z.string().optional(),
  /** Who reviews new game ideas: one or more addresses, separated by commas. */
  IDEAS_EMAIL_TO: z
    .string()
    .default(DEFAULT_IDEA_REVIEWERS.join(","))
    .transform((s) => s.split(",").map((a) => a.trim()).filter(Boolean))
    .pipe(z.array(z.string().email()).min(1).max(10)),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
    cached = parsed.data;
  }
  return cached;
}
