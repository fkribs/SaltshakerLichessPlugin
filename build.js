// The host runs one CommonJS entry in a VM without require().
const fs = require("node:fs");
const sources = ["lichess", "stats", "index"].map(name => fs.readFileSync("src/" + name + ".js", "utf8"));
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.js", sources.join("\n"));
