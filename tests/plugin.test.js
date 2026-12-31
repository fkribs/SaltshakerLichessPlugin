const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { setImmediate: flush } = require("node:timers/promises");
const code = require("node:fs").readFileSync("dist/index.js", "utf8");

async function setup(...results) {
  const handlers = {}, events = [], voice = [], ids = [];
  let tick, delay, stopped = false;
  const context = { module: {}, URL,
    setTimeout(fn, ms) { tick = fn; delay = ms; },
    clearTimeout() { tick = null; }
  };
  vm.runInNewContext(code, context);
  const plugin = context.module.exports;
  await plugin.onInit({
    settings: { get: (_, fallback) => fallback, onChange(fn) { handlers.setting = fn; } },
    log() {}, stop() { stopped = true; },
    sendEvent(type, data, player) {
      if (type === "gameEvent") events.push(data);
      else voice.push([type, data, player]);
    },
    on(name, fn) { handlers[name] = fn; },
    host: {
      browser: { subscribe() {}, unsubscribe() {}, closeWindow() {},
        openWindow({ url, title }) {
          assert.equal(url, "https://lichess.org/");
          assert.equal(title, "Lichess - Saltshaker");
        } },
      readLichessGame(id) {
        ids.push(id);
        const result = results.shift();
        if (result instanceof Error) throw result;
        return typeof result === "string" ? { status: result } : result;
      }
    }
  });
  return { ids, events, voice, plugin, handlers, stopped: () => stopped, delay: () => tick && delay,
    async tick() { const fn = tick; tick = null; await fn(); },
    async go(path) { handlers["browser:Navigated"]({ url: new URL(path, "https://lichess.org").href }); await flush(); }
  };
}

test("only API-confirmed games start, player secrets never leave the parser", async () => {
  const p = await setup("created", "started", "started", {status:"mate", winner:"white"});
  await p.go("https://fake.lichess.org/abcd1234");
  await p.go("/analysis/abcd1234");
  await p.go("/abcd1234priv");
  assert.deepEqual(p.ids, ["abcd1234"]);
  assert.equal(p.events.length, 0);
  await p.tick();
  await p.go("/abcd1234/black#4");
  await p.go("/game/abcd1234");
  await p.tick();
  await p.tick();
  assert.deepEqual(p.events.map(e => e.kind), ["started", "ended"]);
  assert.deepEqual(p.voice, []);
  assert.equal(p.events[1].winnerId, "white");
  assert.equal(p.events[0].gameId, "lichess:abcd1234");
  assert.equal(p.delay(), null);
});

test("history, leaving a board, and closing a window are not game results", async () => {
  const p = await setup("draw", "started", "started");
  await p.go("/aaaa1111");
  await p.go("/aaaa2222");
  await p.go("/");
  await p.go("/aaaa3333");
  p.handlers["browser:WindowClosed"]();
  assert.equal(p.stopped(), true);
  assert.deepEqual(p.events.map(e => e.kind), ["started", "detached", "started"]);
  assert.equal(p.delay(), null);
});

test("serialize board changes, ignore stale replies, back off and recover", async () => {
  const pending = Promise.withResolvers();
  const p = await setup(pending.promise, {retryMs:60000}, new Error("offline"), "started", "aborted");
  await p.go("/abcdefgh");
  await p.go("/12345678");
  assert.equal(p.ids.length, 1);
  pending.resolve({status:"started"});
  await flush();
  assert.equal(p.events.length, 0);
  await p.tick();
  assert.equal(p.delay(), 60000);
  await p.tick();
  assert.equal(p.delay(), 15000);
  await p.tick();
  await p.tick();
  assert.deepEqual(p.events.map(e => e.kind), ["started", "ended"]);
});

test("disposing during a request prevents late events and timers", async () => {
  const pending = Promise.withResolvers();
  const p = await setup(pending.promise);
  await p.go("/abcdefgh");
  await p.plugin.onDispose();
  pending.resolve({status:"started"});
  await flush();
  assert.equal(p.events.length, 0);
  assert.ok(!p.delay());
});

test("voice tracks one live seat through login, logout, rematch and finish", async () => {
  const playing = { status: "started", voicePlayer: "alice" };
  const p = await setup("started", playing, playing, "started", playing, playing, "draw");
  await p.go("/aBCd1234priv");
  assert.deepEqual(p.voice, []);
  for (let i = 0; i < 4; i++) await p.tick();
  await p.go("/next1234/black");
  await p.tick();
  await p.plugin.onDispose();
  assert.deepEqual(p.voice, ["aBCd1234", "aBCd1234", "next1234"].flatMap(id =>
    ["connect", "disconnect"].map(event => [event, "lichess:" + id, "alice"])));
});

test("close, dispose and navigation each leave exactly once", async () => {
  for (const action of ["close", "dispose", "navigate"]) {
    const p = await setup({ status: "started", voicePlayer: "bob" });
    await p.go("/game1234");
    if (action === "close") p.handlers["browser:WindowClosed"]();
    if (action === "navigate") await p.go("/");
    await p.plugin.onDispose();
    assert.deepEqual(p.voice.map(e => e[0]), ["connect", "disconnect"]);
  }
});

test("finished calls persist through the lobby until a new opponent or explicit close", async () => {
  const playing = {status:"started", voicePlayer:"alice"};
  const p = await setup(playing, "draw", playing, "mate");
  await p.go("/abcd1234");
  await p.tick();
  await p.go("/");
  assert.deepEqual(p.events.map(e => e.kind), ["started","ended"]);
  assert.deepEqual(p.voice, [["connect","lichess:abcd1234","alice"]]);
  await p.go("/efgh5678");
  assert.deepEqual(p.voice.slice(1), [["disconnect","lichess:abcd1234","alice"],["connect","lichess:efgh5678","alice"]]);
  p.handlers.setting({key:"hangupOnGameEnd", value:true});
  await p.tick();
  assert.deepEqual(p.voice[3], ["disconnect","lichess:efgh5678","alice"]);
  await p.plugin.onDispose();
  assert.equal(p.voice.length,4);
});
