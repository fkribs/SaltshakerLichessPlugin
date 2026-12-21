// The tests load this module in Node. Installed plugins use the worker protocol.
const testing = typeof module !== "undefined";
if (!testing) importScripts("chess.js");
const { Chess } = testing ? require("chess.js") : self.rules;

let fish;
function engine() {
  const child = new Worker("stockfish.js");
  child.postMessage("ucinewgame");
  let pending, dead = false;
  const fail = () => { dead = true; pending?.reject(Error("Stockfish stopped")); };
  child.onerror = fail;
  child.onmessage = ({ data: line }) => {
    if (!pending) return;
    const match = line.match(/^info depth (\d+) .*score (cp|mate) (-?\d+)/);
    if (match) pending.score = { depth: Number(match[1]), [match[2]]: Number(match[3]) * pending.side };
    if (line.startsWith("bestmove ")) {
      if (!pending.score) return fail();
      pending.resolve({ ...pending.score, best: line.split(" ")[1] });
    }
  };
  return {
    async evaluate(board) {
      if (dead) throw Error("Engine unavailable");
      let timeout;
      try {
        return await new Promise((resolve, reject) => {
          pending = { resolve, reject, side: board.turn() === "w" ? 1 : -1 };
          timeout = setTimeout(fail, 15000);
          child.postMessage("position fen " + board.fen());
          child.postMessage("go depth 12 nodes 25000");
        });
      } finally { clearTimeout(timeout); pending = null; }
    },
    reset() { child.postMessage("ucinewgame"); }
  };
}

const values = { p: 1, n: 3, b: 3, r: 5, q: 9 };
async function review({ moves, evaluations, slot }, progress = () => {}) {
  if (!Array.isArray(moves) || !moves.length || moves.length > 600 || ![0, 1].includes(slot)) return null;
  const board = new Chess(), points = [], played = [];
  let fork = null, sacrifice = null;
  const color = slot ? "b" : "w";
  fish?.reset();
  for (let i = 0; i < moves.length; i++) {
    const move = board.move(moves[i], { strict: true });
    played.push(move);
    if (!fork && move.color === color && move.piece === "n" && board.isCheck()) {
      const queen = board.findPiece({ type: "q", color: board.turn() });
      if (queen.some(square => board.attackers(square, color).includes(move.to)) &&
          board.attackers(board.findPiece({ type: "k", color: board.turn() })[0], color).includes(move.to))
        fork = i + 1;
    }
    // Keep supplied Lichess numbers. No search is needed in terminal positions.
    let point = evaluations?.[i];
    // A claimable draw doesn't end the recorded game until it was claimed.
    if (!point && !(i === moves.length - 1 && board.isGameOver())) {
      fish ??= engine();
      point = await fish.evaluate(board);
      await new Promise(resolve => setTimeout(resolve, 35));
    }
    // Lichess provides alternatives only for inaccuracies. A mate puzzle
    // still needs a legal answer, which we can find from the saved board.
    if (point?.mate && !point.best && i + 1 < moves.length &&
        Math.sign(point.mate) === (board.turn() === "w" ? 1 : -1)) {
      const mate = Math.abs(point.mate) === 1 &&
        board.moves({ verbose: true }).find(candidate => candidate.san.endsWith("#"));
      if (mate) point = { ...point, best: mate.lan };
    }
    points.push(point ?? null);
    progress(Math.floor(99 * (i + 1) / moves.length));
    if (i % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  // A voluntary material offer, accepted immediately, still down at
  // least an exchange after our reply. Check the evaluation on both sides.
  const advantage = p => p && (slot ? -1 : 1) * (p.cp ?? Math.sign(p.mate) * 10000);
  for (let i = 1; i + 2 < moves.length; i++) {
    const m = played[i], reply = played[i + 1], next = played[i + 2];
    if (m.color !== color || !reply.captured || reply.to !== m.to || reply.captured !== m.piece ||
        m.promotion || next.promotion || values[m.piece] - (values[m.captured] || 0) - (values[next.captured] || 0) < 2) continue;
    if (points[i - 1] && !points[i - 1].best) {
      fish ??= engine();
      const suggestion = await fish.evaluate(new Chess(m.before));
      if (suggestion.best === m.lan) points[i - 1] = { ...points[i - 1], best: suggestion.best };
    }
    const before = advantage(points[i - 1]), after = advantage(points[i]), accepted = advantage(points[i + 1]);
    if (before == null || after == null || accepted == null || after < 0 || accepted < 0 ||
        after < Math.min(before, 600) - 50 || points[i - 1].best !== m.lan) continue;
    if (!sacrifice || values[m.piece] > values[played[sacrifice - 1].piece]) sacrifice = i + 1;
  }
  return { evaluations: points, fork, sacrifice };
}

if (testing) module.exports = review;
else self.onmessage = async ({ data: { token, job } }) => {
  try {
    const result = await review(job, percent => self.postMessage({ token, type: "progress", percent }));
    self.postMessage({ token, type: "result", result });
  } catch {
    self.postMessage({ token, type: "error" });
  }
};
