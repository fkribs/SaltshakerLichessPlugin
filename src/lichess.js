const lichess = {
  key: "lichess",
  home: "https://lichess.org/",
  gameId(url) {
    const page = new URL(url);
    if (page.origin !== new URL(this.home).origin) return null;
    // A player's URL can include four private characters. Drop them here.
    return /^\/(?:game\/)?([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(?:white|black))?\/?$/.exec(page.pathname)?.[1] || null;
  },
  async read(host, id, observer) {
    const game = await host.readLichessGame(id);
    if (!game || game.retryMs) return game;
    observer?.(game);
    if (game.status === "created") return { phase: "waiting" };
    if (game.status === "started") return { phase: "live", player: game.voicePlayer };
    if (["aborted", "mate", "resign", "stalemate", "timeout", "draw", "outoftime",
         "cheat", "noStart", "unknownFinish", "variantEnd"].includes(game.status)) {
      return { phase: "finished", winner: game.winner };
    }
    throw Error("Unknown Lichess status");
  }
};
