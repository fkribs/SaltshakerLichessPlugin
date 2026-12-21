// The host runs one CommonJS entry in a VM without require().
const fs = require("node:fs");
const sources = ["lichess", "stats", "index"].map(name => fs.readFileSync("src/" + name + ".js", "utf8"));
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.js", sources.join("\n"));

// A separate, lazy review entry. The regular plugin VM never loads engine assets.
const read = file => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const fish = "node_modules/stockfish/bin/stockfish-19-lite-single";
const worker = [
  "const engineScript = " + JSON.stringify(read(fish + ".js")) + ";",
  "const engineBytes = " + JSON.stringify(fs.readFileSync(fish + ".wasm", "base64")) + ";",
  "const rules = {};",
  "(function(exports) {", read("node_modules/chess.js/dist/cjs/chess.js"), "})(rules);",
  "const module = {};",
  read("src/review.js").replace('require("chess.js")', 'rules'),
  "self.onmessage = async ({ data }) => {",
  "  try { self.postMessage(await module.exports(data, () => true)); }",
  "  catch { self.postMessage(null); }",
  "};"
];
fs.writeFileSync("dist/review.js", worker.join("\n"));
fs.writeFileSync("dist/Stockfish.txt", read("stockfish-source.txt") + "\n" + read("node_modules/stockfish/Copying.txt"));
fs.copyFileSync("node_modules/chess.js/LICENSE", "dist/chess.js-LICENSE.txt");
