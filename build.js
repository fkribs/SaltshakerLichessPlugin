// The host runs one CommonJS entry in a VM without require().
const fs = require("node:fs");
const sources = ["lichess", "stats", "index"].map(name => fs.readFileSync("src/" + name + ".js", "utf8"));
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.js", sources.join("\n"));

// The isolated review worker only sees the files listed in the catalog.
const read = file => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const fish = "node_modules/stockfish/bin/stockfish-19-lite-single";
for (const ext of [".js", ".wasm"]) fs.copyFileSync(fish + ext, "dist/stockfish" + ext);
fs.writeFileSync("dist/chess.js", "(function(exports){\n" + read("node_modules/chess.js/dist/cjs/chess.js") + "\n})(self.rules = {});\n");
fs.writeFileSync("dist/review.js", read("src/review.js"));
fs.writeFileSync("dist/Stockfish.txt", read("stockfish-source.txt") + "\n" + read("node_modules/stockfish/Copying.txt"));
fs.copyFileSync("node_modules/chess.js/LICENSE", "dist/chess.js-LICENSE.txt");
