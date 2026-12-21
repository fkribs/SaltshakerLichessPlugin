const events = ["Navigated", "WindowClosed"];

module.exports = {
  readGame: lichessReport,
  async onInit(api) {
    const { browser } = api.host;
    if (!api.host.readLichessGame) throw Error("Lichess requires Saltshaker 3.19.0 or newer.");
    const observer = api.stats?.registerLichess?.(lichessReport);
    let current = null;
    let timer, busy = false, stopped = false;

    function publish(game, kind, winnerId) {
      api.log("[Lichess]", kind, game.key);
      api.sendEvent("gameEvent", {
        schemaVersion: 1, gameId: game.key, kind, sequence: ++game.sequence,
        createdAtUnixMs: Date.now(), winnerId
      });
    }

    function voice(game, player) {
      if (!game || game.player === player) return;
      if (game.player) api.sendEvent("disconnect", game.key, game.player);
      game.player = player;
      if (player) api.sendEvent("connect", game.key, player);
    }

    async function poll() {
      if (!current || stopped || busy) return;
      const game = current;
      busy = true;
      let delay = 4000;
      try {
        const state = await lichess.read(api.host, game.id, observer);
        if (current !== game || stopped) return;
        if (!state) {
          // Non-game routes can also have eight letters. Allow a short creation race.
          if (!game.live && ++game.misses >= 2) { game.finished = true; return; }
          delay = 10000;
        } else if (state.retryMs) {
          delay = state.retryMs;
        } else if (state.phase === "finished") {
          voice(game);
          if (game.live) publish(game, "ended", state.winner);
          game.live = false;
          game.finished = true;
          return;
        } else if (state.phase === "live") {
          if (!game.live) {
            game.live = true;
            publish(game, "started");
          }
          voice(game, state.player);
        }
      } catch (error) {
        api.log("[Lichess] Status unavailable, retrying", error.message);
        delay = 15000;
      } finally {
        busy = false;
        if (!stopped && current && !current.finished)
          timer = setTimeout(poll, current === game ? delay : 0);
      }
    }

    function navigate({ url }) {
      if (stopped) return;
      const id = lichess.gameId(url);
      const next = id ? { id, key: lichess.key + ":" + id, sequence: Date.now(), misses: 0 } : null;
      if (next?.key === current?.key && !current?.finished) return;
      clearTimeout(timer);
      voice(current);
      if (current?.live) publish(current, "detached");
      current = next;
      void poll();
    }

    this.onDispose = async () => {
      voice(current);
      stopped = true;
      clearTimeout(timer);
      await browser.unsubscribe({ events });
      browser.closeWindow();
    };
    api.on("browser:Navigated", navigate);
    api.on("browser:WindowClosed", () => { voice(current); stopped = true; clearTimeout(timer); api.stop(); });
    await browser.subscribe({ events });
    await browser.openWindow({ url: lichess.home, title: "Lichess - Saltshaker", height: 900 });
  }
};
