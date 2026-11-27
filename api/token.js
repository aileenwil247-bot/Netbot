const { timingSafeEqual } = require("crypto");
const { getRedis } = require("../lib/redis");

const KEY = "netflix:nftoken";
const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

function authorized(req) {
  const got = Buffer.from(req.headers.authorization || "");
  const want = Buffer.from(`Bearer ${ADMIN_API_KEY || ""}`);
  if (got.length !== want.length) return false;
  return timingSafeEqual(got, want);
}

module.exports = async (req, res) => {
  if (!ADMIN_API_KEY)
    return res.status(500).json({ error: "ADMIN_API_KEY not configured" });
  if (!authorized(req))
    return res.status(401).json({ error: "unauthorized" });

  const redis = getRedis();

  if (req.method === "GET") {
    const raw = await redis.get(KEY);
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
    const { nftoken } = req.body || {};
    if (!nftoken || typeof nftoken !== "string" || nftoken.length < 100)
      return res.status(400).json({ error: "bad token" });
    const rec = { token: nftoken, updated_at: Date.now() };
    await redis.set(KEY, JSON.stringify(rec));
    return res.status(200).json({
      ok: true,
      length: nftoken.length,
      updated_at: rec.updated_at,
    });
  }

  return res.status(405).json({ error: "GET or POST only" });
};
