const crypto = require("crypto");

const BOT_TOKEN = process.env.BOT_TOKEN;
const NETFLIX_NFTOKEN = process.env.NETFLIX_NFTOKEN;

function validateInitData(initData) {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) throw new Error("missing hash");
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");

  const secret = crypto
    .createHmac("sha256", "WebAppData")
    .update(BOT_TOKEN)
    .digest();

  const computed = crypto
    .createHmac("sha256", secret)
    .update(dataCheckString)
    .digest("hex");

  if (!crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(hash)))
    throw new Error("bad signature");

  const authDate = Number(params.get("auth_date")) * 1000;
  if (Date.now() - authDate > 24 * 60 * 60 * 1000)
    throw new Error("expired");

  return JSON.parse(params.get("user") || "{}");
}

module.exports = async (req, res) => {
  try {
    const initData = req.headers["x-telegram-init-data"] || "";
    const user = validateInitData(initData);

    if (!user.id) return res.status(401).json({ error: "no user" });

    if (!NETFLIX_NFTOKEN)
      return res.status(503).json({ error: "token not configured" });

    const target =
      "https://www.netflix.com/unsupported?nftoken=" +
      encodeURIComponent(NETFLIX_NFTOKEN);

    res.setHeader("Cache-Control", "no-store");
    return res.redirect(302, target);
  } catch (e) {
    return res.status(401).json({ error: e.message });
  }
};
