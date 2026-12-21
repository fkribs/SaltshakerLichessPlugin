const test = require("node:test");
const assert = require("node:assert/strict");
const convert = require("node:vm").runInNewContext(
  require("node:fs").readFileSync("src/stats.js", "utf8") + "; lichessReport");
const sample = {
  id: "AbCd1234", createdAt: 1700000000000, lastMoveAt: 1700000090000,
  status: "resign", winner: "black", rated: true, speed: "blitz", variant: "standard",
  moves: "e4 e5 Nc3", players: {
    white: { user: { id: "alice" }, rating: 2050, ratingDiff: -9 },
    black: { user: { id: "bob" }, rating: 1960, ratingDiff: 9 }
  }
};

test("both players agree on game key, move counts and historical ratings", () => {
  const a = convert(sample, "alice"), b = convert(sample, "bob");
  assert.equal(a.gameKey, "lichess:AbCd1234");
  assert.equal(b.gameKey, a.gameKey);
  assert.equal(b.localSlot, 1);
  assert.equal(a.players[1].handle, "bob");
  assert.equal(a.players[0].handle, undefined);
  assert.equal(a.players[0].metrics.moves, 2);
  assert.equal(a.players[1].metrics.moves, 1);
  assert.equal(a.players[0].final.change, -9);
  assert.equal(a.players[1].outcome, "win");
  assert.equal(a.durationMs, 90000);
  assert.equal(a.chessScore.san, "e4 e5 Nc3");
  assert.deepEqual(a.chessScore, b.chessScore);
});

test("preserve Black to move, fullmove number, clocks and special notation", () => {
  const initialFen = "4k2r/8/8/8/8/8/P7/4K3 b k - 0 17";
  const game = convert({ ...sample, initialFen, moves: "O-O  a4\nRf1+",
    clocks: [5900, 5800, 5600], clock: { initial: 60, increment: 1 } }, "alice");
  assert.equal(game.chessScore.initialFen, initialFen);
  assert.equal(game.chessScore.san, "O-O a4 Rf1+");
  assert.deepEqual(game.chessScore.clocks, [5900, 5800, 5600]);
  assert.equal(game.chessScore.increment, 1);
  assert.equal(game.players[1].metrics.moves, 2);
  assert.equal(game.players[0].metrics.moves, 1);
});

test("skip spectators, aborted, unfinished and uploaded games and count draws", () => {
  for (const status of ["started", "aborted", "noStart", "unknownFinish"])
    assert.equal(convert({ ...sample, status }, "bob"), null);
  assert.equal(convert(sample, "carol"), null);
  assert.equal(convert({ ...sample, source: "import" }, "bob"), null);
  assert.equal(convert({ ...sample, lastMoveAt: sample.createdAt + 86400001 }, "alice"), null);
  const draw = convert({ ...sample, status: "stalemate", winner: undefined }, "bob");
  assert.ok(draw.players.every(p => p.outcome === "draw"));
});

test("keep only standard-game evaluations and align the next recommendation", () => {
  const game = { ...sample, analysis: [{ eval: -10 }, { mate: 2, best: "e7e5" }] };
  assert.equal(convert(game, "alice").chessScore.evaluations, undefined);
  const points = convert(game, "alice", true).chessScore.evaluations;
  assert.deepEqual(JSON.parse(JSON.stringify(points)), [{ cp: -10, best: "e7e5" }, { mate: 2 }, null]);
  assert.equal(convert({ ...game, variant: "chess960" }, "alice", true).chessScore.evaluations, undefined);
  assert.equal(convert({ ...game, status: "started" }, "alice"), null);
});
