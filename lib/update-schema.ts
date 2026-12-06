import { z } from "zod";
import { GAMES } from "@/lib/games";
import { MAX_DIRECTIONS, updateKind } from "@/lib/updates";

/** What the "Suggest an update" page sends. `website` is a hidden trap field that only robots fill in. */
export const updateSchema = z.object({
  game: z.string().refine((slug) => GAMES.some((g) => g.slug === slug), "Pick one of the games"),
  kind: z.string().refine((id) => !!updateKind(id), "Pick what kind of update"),
  directions: z.string().trim().min(20, "Tell us a little more (at least 20 letters).").max(MAX_DIRECTIONS),
  device: z.string().regex(/^[0-9a-f-]{36}$/, "Bad device"),
  website: z.string().max(200).optional(),
});
export type UpdateRequest = z.output<typeof updateSchema>;
