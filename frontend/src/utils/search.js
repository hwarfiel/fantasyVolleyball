// ---------------------------------------------------------------------------
// Player search matching.
//
// Player lists (draft board, free agents) are held in full on the client, so
// searching is a local filter over name + school. Every whitespace-separated
// token has to hit somewhere, which makes "wisc pham" work as well as either
// half on its own.
// ---------------------------------------------------------------------------

export function playerMatches(player, query) {
  const tokens = String(query || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = `${player?.name || ""} ${player?.real_team || ""}`.toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}
