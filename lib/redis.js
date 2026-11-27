// Minimal Upstash REST client using the built-in fetch. No npm dependencies.
let _cfg = null;

function config() {
  if (_cfg) return _cfg;

  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error(
      "Redis env vars missing: set KV_REST_API_URL+KV_REST_API_TOKEN " +
      "or UPSTASH_REDIS_REST_URL+UPSTASH_REDIS_REST_TOKEN"
    );
  }
  _cfg = { url: url.replace(/\/+$/, ""), token };
  return _cfg;
}

async function command(cmd) {
  const { url, token } = config();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(`upstash ${res.status}: ${body.slice(0, 200)}`);
  }
  const json = JSON.parse(body);
  if (json.error) throw new Error(`upstash: ${json.error}`);
  return json.result;
}

function getRedis() {
  return {
    get:  (key)      => command(["GET", key]),
    set:  (key, val) => command(["SET", key, val]),
    del:  (key)      => command(["DEL", key]),
  };
}

module.exports = { getRedis };
