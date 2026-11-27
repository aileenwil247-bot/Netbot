// Botkeep Redis via ioredis. Singleton per cold start.
let _client = null;

function getRedis() {
  if (_client) return _client;

  let Redis;
  try {
    Redis = require("ioredis");
  } catch (e) {
    throw new Error(`ioredis not installed: ${e.message}`);
  }

  const url = process.env.BOTKEEP_REDIS_URL || process.env.REDIS_URL;
  if (!url) throw new Error("BOTKEEP_REDIS_URL not set");

  if (process.env.DEBUG_REDIS === "1") {
    const masked = url.replace(/:\/\/([^:]+):[^@]+@/, "://$1:***@");
    console.log("[redis] connecting:", masked);
  }

  const tlsOpts =
    url.startsWith("rediss://")
      ? { rejectUnauthorized: process.env.REDIS_TLS_VERIFY === "1" }
      : undefined;

  _client = new Redis(url, {
    tls: tlsOpts,
    maxRetriesPerRequest: 3,
    connectTimeout: 10000,
    keepAlive: 10000,
  });

  _client.on("error", (e) => console.error("[redis] error:", e.message));
  _client.on("connect", () => console.log("[redis] connected"));
  _client.on("ready", () => console.log("[redis] ready"));

  return _client;
}

module.exports = { getRedis };
EOF
