// Botkeep Redis via node-redis v4. Singleton per cold start.
const { createClient } = require("redis");

let _client = null;
let _ready = null;

function getRedis() {
  if (!_client) {
    const url = process.env.BOTKEEP_REDIS_URL || process.env.REDIS_URL;
    if (!url) throw new Error("BOTKEEP_REDIS_URL not set");

    if (process.env.DEBUG_REDIS === "1") {
      console.log("[redis] connecting:",
        url.replace(/:\/\/([^:]+):[^@]+@/, "://$1:***@"));
    }

    _client = createClient({
      url,
      socket: {
        tls: url.startsWith("rediss://"),
        rejectUnauthorized: process.env.REDIS_TLS_VERIFY === "1",
        connectTimeout: 10000,
        keepAlive: 10000,
        reconnectStrategy: (n) => (n > 2 ? false : Math.min(n * 200, 1000)),
      },
    });

    _client.on("error", (e) => console.error("[redis] error:", e.message));
    _client.on("connect", () => console.log("[redis] connected"));
    _client.on("ready",   () => console.log("[redis] ready"));

    _ready = _client.connect().catch((e) => {
      console.error("[redis] connect failed:", e.message);
      _client = null;
      _ready = null;
      throw e;
    });
  }

  return {
    get: async (k) => { await _ready; return _client.get(k); },
    set: async (k, v) => { await _ready; return _client.set(k, v); },
    del: async (k) => { await _ready; return _client.del(k); },
  };
}

module.exports = { getRedis };
