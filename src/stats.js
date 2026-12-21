// Append-only dimension IDs shared with ChessStatsPlugin on the server.
const speeds = ["ultraBullet", "bullet", "blitz", "rapid", "classical", "correspondence"];
const variants = ["standard", "chess960", "kingOfTheHill", "threeCheck", "antichess",
  "atomic", "horde", "racingKings", "crazyhouse", "fromPosition"];
const finishes = ["mate", "resign", "stalemate", "timeout", "draw", "outoftime", "cheat", "variantEnd"];

function lichessReport(game, account, supportsGameReview = false) {
  const speed = speeds.indexOf(game.speed);
  const variant = variants.indexOf(game.variant);
  const termination = finishes.indexOf(game.status);
  const durationMs = game.lastMoveAt - game.createdAt;
  if (speed < 0 || variant < 0 || termination < 0 || !Number.isSafeInteger(durationMs) ||
      durationMs <= 0 || durationMs > 86400000 || game.source === "import" ||
      !/^[a-zA-Z0-9]{8}$/.test(game.id) || !account || !game.moves?.trim()) return null;
  const sides = ["white", "black"];
  const localSlot = sides.findIndex(side => game.players[side]?.user?.id === account);
  if (localSlot < 0 || (game.winner && !sides.includes(game.winner))) return null;
  if (!game.winner && !["draw", "stalemate", "timeout", "outoftime"].includes(game.status)) return null;
  // SAN is in play order, even for a custom position with Black to move.
  const moves = game.moves.trim().split(/\s+/);
  const initialFen = game.initialFen && game.initialFen !== "startpos" ? game.initialFen : null;
  const first = initialFen?.split(" ")[1] === "b" ? 1 : 0;
  const chessScore = { san: moves.join(" "), initialFen };
  if (game.clocks?.length === moves.length) chessScore.clocks = game.clocks;
  if (game.clock) {
    chessScore.initial = game.clock.initial;
    chessScore.increment = game.clock.increment;
  }
  // Analysis[i] evaluates the position AFTER move i. Its optional best
  // move is the alternative to the played move, so shift it back one ply.
  if (supportsGameReview && game.variant === "standard" && !initialFen && Array.isArray(game.analysis)) {
    const n = moves.length;
    if (n <= 600 && game.analysis.length <= n && game.analysis.length) {
      const evaluations = Array.from({ length: n }, (_, i) => {
        const point = game.analysis[i], best = game.analysis[i + 1]?.best;
        const value = Number.isInteger(point?.mate) && Math.abs(point.mate) <= 500 ? { mate: point.mate }
          : Number.isInteger(point?.eval) && Math.abs(point.eval) <= 100000 ? { cp: point.eval } : null;
        if (value && typeof best === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best)) value.best = best;
        return value;
      });
      if (evaluations.some(Boolean) && JSON.stringify(evaluations).length < 40000)
        chessScore.evaluations = evaluations;
    }
  }
  const players = sides.map((side, slot) => {
    const player = game.players[side];
    const handle = player?.user?.id;
    const final = {};
    if (Number.isInteger(player?.rating)) final.rating = player.rating;
    if (Number.isInteger(player?.ratingDiff)) final.change = player.ratingDiff;
    return {
      slot, identity: handle ? "lichess:" + handle : "guest:" + game.id + ":" + side,
      ...(slot !== localSlot && handle ? { handle } : {}),
      dimensions: { color: slot }, final, metrics: { moves: Math.floor((moves.length + Number(slot === first)) / 2) },
      outcome: !game.winner ? "draw" : game.winner === side ? "win" : "loss"
    };
  });
  return {
    gameKey: "lichess:" + game.id, localSlot, mode: "lichess", durationMs,
    startedUtc: new Date(game.createdAt).toISOString(), endedUtc: new Date(game.lastMoveAt).toISOString(),
    dimensions: { speed, variant, rated: game.rated ? 1 : 0, termination },
    chessScore, finish: {}, players, events: [], pairs: [], partial: false
  };
}
