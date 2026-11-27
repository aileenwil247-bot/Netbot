const crypto = require("crypto");
const { getRedis } = require("../lib/redis");

const BOT_TOKEN = process.env.BOT_TOKEN;

function validateInitData(initData) {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) throw new Error("missing hash");
  params.delete("hash");

  const dcs = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");

  const secret = crypto
    .createHmac("sha256", "WebAppData")
    .update(BOT_TOKEN)
    .digest();
  const computed = crypto
    .createHmac("sha256", secret)
    .update(dcs)
    .digest("hex");

  const a = Buffer.from(computed);
  const b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
    throw new Error("bad signature");

  const authDate = Number(params.get("auth_date")) * 1000;
  if (Date.now() - authDate > 24 * 60 * 60 * 1000) throw new Error("expired");

  return JSON.parse(params.get("user") || "{}");
}

module.exports = async (req, res) => {
  try {
    const user = validateInitData(req.headers["x-telegram-init-data"] || "");
    if (!user.id) return res.status(401).json({ error: "no user" });

    const raw = await getRedis().get("netflix:nftoken");
    if (!raw) return res.status(503).json({ error: "No token uploaded yet." });

    const rec = typeof raw === "string" ? JSON.parse(raw) : raw;
    const url =
      "https://www.netflix.com/unsupported?nftoken=" +
      encodeURIComponent(rec.token);

    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ url, updated_at: rec.updated_at });
  } catch (e) {
    return res.status(401).json({ error: e.message });
  }
};
