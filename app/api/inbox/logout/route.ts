import { signOutCookie } from "@/lib/inbox";

export const POST = () => Response.json({ ok: true }, { headers: { "Set-Cookie": signOutCookie() } });
