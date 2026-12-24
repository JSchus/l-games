import { afterAll, describe, expect, it, vi } from "vitest";

const before = process.env.INBOX_PASSWORD;
afterAll(() => {
  if (before === undefined) delete process.env.INBOX_PASSWORD;
  else process.env.INBOX_PASSWORD = before;
  vi.resetModules();
});

describe("a too-short inbox password", () => {
  it("keeps the inbox locked, and doesn't break the rest of the site's settings", async () => {
    vi.resetModules();
    process.env.INBOX_PASSWORD = "short";
    process.env.DATABASE_URL ??= "postgres://test@localhost/test";
    const { env } = await import("@/lib/env");
    expect(() => env()).not.toThrow();
    const inbox = await import("@/lib/inbox");
    expect(inbox.inboxProblem()).toBe("short-password");
    expect(inbox.inboxReady()).toBe(false);
    expect(inbox.checkPassword("short")).toBe(false);
    expect(inbox.validSession("anything")).toBe(false);
  });

  it("says what's missing when there's no password at all", async () => {
    vi.resetModules();
    delete process.env.INBOX_PASSWORD;
    const inbox = await import("@/lib/inbox");
    expect(inbox.inboxProblem()).toBe("no-password");
  });
});
