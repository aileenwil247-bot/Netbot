const crypto = require("crypto");

const BOT_TOKEN = process.env.BOT_TOKEN;
const KEY = "netflix:nftoken";

function validateInitData(initData) {
  if (!BOT_TOKEN) throw new Error("BOT_TOKEN not configured");
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) throw new Error("missing hash");
  params.delete("hash");

  const dcs = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");

  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const computed = crypto.createHmac("sha256", secret).update(dcs).digest("hex");

  const a = Buffer.from(computed);
  const b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
    throw new Error("bad signature");

  const authDate = Number(params.get("auth_date")) * 1000;
  if (Date.now() - authDate > 24 * 60 * 60 * 1000) throw new Error("expired");

  return JSON.parse(params.get("user") || "{}");
}

async function handler(req, res) {
  let user;
  try { user = validateInitData(req.headers["x-telegram-init-data"] || ""); }
  catch (e) { return res.status(401).json({ error: e.message }); }

  if (!user.id) return res.status(401).json({ error: "no user" });

  let redis;
  try {
    const { getRedis } = require("../lib/redis");
    redis = getRedis();
  } catch (e) {
    return res.status(500).json({ error: `redis init failed: ${e.message}` });
  }

  let raw;
  try { raw = await redis.get(KEY); }
  catch (e) { return res.status(502).json({ error: `redis get failed: ${e.message}` }); }
  if (!raw) return res.status(503).json({ error: "No token uploaded yet." });

  const rec = typeof raw === "string" ? JSON.parse(raw) : raw;
  const url = "https://www.netflix.com/unsupported?nftoken=" + encodeURIComponent(rec.token);

  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ url, updated_at: rec.updated_at });
}

module.exports = async (req, res) => {
  try { return await handler(req, res); }
  catch (e) {
    console.error("[launch] uncaught:", e);
    return res.status(500).json({ error: `uncaught: ${e.message}` });
  }
};
