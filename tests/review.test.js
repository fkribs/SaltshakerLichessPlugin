const test = require("node:test");
const assert = require("node:assert/strict");
test("royal fork requires the same knight attacking both pieces", async () => {
  const review = require("../src/review");
  const moves = "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7".split(" ");
  // Nxf7 forks queen and rook, not king.
  const run = line => review({ moves: line, slot: 0, evaluations: line.map(() => ({ cp: 0 })) }, () => true);
  assert.equal((await run(moves)).fork, null);
  const fork = "e4 e5 Nf3 Qf6 Nc3 Ke7 Nd5+".split(" ");
  assert.equal((await run(fork)).fork, 7);
});

test("accepted material offer must be recommended and retain compensation", async () => {
  const review = require("../src/review");
  const moves = "e4 e5 Bc4 Nc6 Bxf7+ Kxf7 Nf3".split(" ");
  const evaluations = moves.map(() => ({ cp: 10 }));
  evaluations[3].best = "c4f7";
  const job = { moves, slot: 0, evaluations };
  assert.equal((await review(job, () => true)).sacrifice, 5);
  evaluations[4].cp = -350;
  assert.equal((await review(job, () => true)).sacrifice, null);
});
