const { timingSafeEqual } = require("crypto");

const KEY = "netflix:nftoken";
const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

function authorized(req) {
  const got  = Buffer.from(req.headers.authorization || "");
  const want = Buffer.from(`Bearer ${ADMIN_API_KEY || ""}`);
  if (got.length !== want.length) return false;
  return timingSafeEqual(got, want);
}

async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
    if (typeof req.body === "string") {
      try { return JSON.parse(req.body); } catch { return {}; }
    }
  }
  return await new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

async function handler(req, res) {
  if (!ADMIN_API_KEY)
    return res.status(500).json({ error: "ADMIN_API_KEY not configured" });
  if (!authorized(req))
    return res.status(401).json({ error: "unauthorized" });

  let redis;
  try {
    const { getRedis } = require("../lib/redis");
    redis = getRedis();
  } catch (e) {
    return res.status(500).json({ error: `redis init failed: ${e.message}` });
  }

  if (req.method === "GET") {
    let raw;
    try { raw = await redis.get(KEY); }
    catch (e) { return res.status(502).json({ error: `redis get failed: ${e.message}` }); }
    if (!raw) return res.status(200).json({ present: false });
    const rec = typeof raw === "string" ? JSON.parse(raw) : raw;
    return res.status(200).json({
      present: true,
      length: rec.token.length,
      updated_at: rec.updated_at,
      preview: `${rec.token.slice(0, 8)}…${rec.token.slice(-4)}`,
    });
  }

  if (req.method === "POST") {
    let body;
    try { body = await readJsonBody(req); }
    catch (e) { return res.status(400).json({ error: `body parse failed: ${e.message}` }); }

    const { nftoken } = body || {};
    if (!nftoken || typeof nftoken !== "string" || nftoken.length < 100)
      return res.status(400).json({ error: "bad token" });

    const rec = { token: nftoken, updated_at: Date.now() };
    try { await redis.set(KEY, JSON.stringify(rec)); }
    catch (e) { return res.status(502).json({ error: `redis set failed: ${e.message}` }); }

    return res.status(200).json({
      ok: true, length: nftoken.length, updated_at: rec.updated_at,
    });
  }

  return res.status(405).json({ error: "GET or POST only" });
}

module.exports = async (req, res) => {
  try { return await handler(req, res); }
  catch (e) {
    console.error("[token] uncaught:", e);
    return res.status(500).json({ error: `uncaught: ${e.message}` });
  }
};
