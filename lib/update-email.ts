import { GAMES } from "@/lib/games";
import type { UpdateRequest } from "@/lib/update-schema";
import { updateKind } from "@/lib/updates";

/** The review email for an update request: plain text, so nothing a player types can change how it looks. */
export function updateEmail(id: string, u: UpdateRequest): { subject: string; text: string } {
  const game = GAMES.find((g) => g.slug === u.game);
  const kind = updateKind(u.kind);
  const gameName = game?.title ?? u.game;
  return {
    subject: `Update idea for ${gameName}: ${kind?.label ?? u.kind}`,
    text: [
      "An update idea for an existing game was sent in from L Games (schuster.me/l-games/update).",
      "",
      `Game: ${game ? `${game.emoji} ${game.title}` : u.game} (public/${u.game}/)`,
      `Kind of update: ${kind ? `${kind.emoji} ${kind.label}` : u.kind}`,
      "",
      "Their directions:",
      u.directions,
      "",
      `Update id: ${id}`,
      "To build it, start a Claude session on the l-games repo and paste this email.",
    ].join("\n"),
  };
}
