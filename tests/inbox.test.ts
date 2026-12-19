import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.INBOX_PASSWORD = "test-inbox-password";
  process.env.DATABASE_URL ??= "postgres://test@localhost/test";
});

const { checkPassword, sessionCookie, signOutCookie, validSession, cookieFrom, INBOX_COOKIE } = await import("@/lib/inbox");
const status = await import("@/app/api/inbox/status/route");
const exportRoute = await import("@/app/api/inbox/export/route");

const valueOf = (setCookie: string) => setCookie.split(";")[0]!.split("=").slice(1).join("=");

describe("the inbox lock", () => {
  it("opens only with the right password", () => {
    expect(checkPassword("test-inbox-password")).toBe(true);
    expect(checkPassword("wrong")).toBe(false);
    expect(checkPassword("")).toBe(false);
  });

  it("gives a locked-down cookie that unlocks it, and never contains the password", () => {
    const c = sessionCookie();
    expect(c).toMatch(/HttpOnly/);
    expect(c).toMatch(/Secure/);
    expect(c).toMatch(/SameSite=Strict/);
    expect(c).toMatch(/Path=\/l-games/);
    expect(c).not.toContain("test-inbox-password");
    expect(validSession(valueOf(c))).toBe(true);
    expect(validSession("made-up")).toBe(false);
    expect(validSession(undefined)).toBe(false);
    expect(signOutCookie()).toMatch(/Max-Age=0/);
  });

  it("reads the cookie from a request", () => {
    const req = new Request("https://x/l-games/inbox", { headers: { cookie: `rbb_session=abc; ${INBOX_COOKIE}=xyz` } });
    expect(cookieFrom(req)).toBe("xyz");
  });

  it("won't change or show anything without unlocking", async () => {
    const body = JSON.stringify({ type: "idea", id: "0b8f6f0e-2c4b-4c8a-9f5e-1a2b3c4d5e6f", status: "built" });
    expect((await status.POST(new Request("https://x/l-games/api/inbox/status", { method: "POST", body }))).status).toBe(401);
    expect((await exportRoute.GET(new Request("https://x/l-games/api/inbox/export"))).status).toBe(401);
  });
});
