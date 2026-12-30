import { quote, hostedUrl } from "../src/data/checkout.ts";
import { randomUUID } from "node:crypto";

const endpoint = "https://api.conta.paybeehive.com.br/v1/payment-links";
const attempts = new Map();

function tooMany(ip) {
  const now = Date.now();
  if (attempts.size > 4096) {
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    if (attempts.size > 4096) return true;
  }
  let bucket = attempts.get(ip);
  if (!bucket || now >= bucket.until) {
    bucket = { count: 0, until: now + 60000 };
    attempts.set(ip, bucket);
  }
  return ++bucket.count > 10;
}

const onlyKeys = (object, keys) => object && typeof object === "object" &&
  !Array.isArray(object) && Object.keys(object).every(k => keys.includes(k));

export default async function checkout(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const fail = (status, code) => res.status(status).json({ error: code });
  const key = process.env.BEEHIVE_SECRET_KEY?.trim();
  if (req.method === "GET") return res.status(200).json({ available: !!key });
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return fail(405, "method");
  }
  if (req.headers.origin !== "https://" + req.headers.host ||
      (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin"))
    return fail(403, "origin");
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") return fail(415, "json");
  if (Number(req.headers["content-length"]) > 16384) return fail(413, "size");
  if (!key) return fail(503, "unavailable");
  if (tooMany(req.headers["x-vercel-forwarded-for"] ?? req.socket?.remoteAddress))
    return fail(429, "limit");

  let cart, payment, shipping;
  try {
    const data = req.body;
    if (!onlyKeys(data, ["items", "payment", "shipping", "coupon", "expectedAmount"]) ||
        !Array.isArray(data.items) || data.items.length > 30 ||
        !data.items.every(i => onlyKeys(i, ["id", "size", "color", "quantity"])))
      return fail(400, "cart");
    ({ payment, shipping } = data);
    cart = quote(data.items, payment, shipping, data.coupon);
    if (data.expectedAmount !== cart.amount) return fail(409, "changed");
  } catch { return fail(400, "cart"); }

  // Only a hosted payment link. No card, customer, charge or recurring API.
  const pix = payment === "pix";
  const ref = randomUUID().slice(0, 8).toUpperCase();
  const title = `BelaCasa #${ref} · ${shipping.toUpperCase()} · ${cart.lines.map(line => line.label).join(" / ")}`;
  try {
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Basic " + Buffer.from(key + ":x").toString("base64"),
        "Content-Type": "application/json", Accept: "application/json",
      },
      body: JSON.stringify({
        title, amount: cart.amount,
        settings: {
          defaultPaymentMethod: payment,
          requestAddress: true, requestPhone: true, requestDocument: true, traceable: true,
          boleto: { enabled: false, expiresInDays: 0 },
          pix: { enabled: pix, expiresInDays: 1 },
          card: { enabled: !pix, freeInstallments: 12, maxInstallments: 12 },
        },
      }),
    });
    if (!response.ok) return fail(502, "provider");
    let link = await response.json();
    // Some create responses omit the URL. Never construct it from the alias.
    if (!link.url && Number.isSafeInteger(link.id) && link.id > 0) {
      const detail = await fetch(endpoint + "/" + link.id, {
        redirect: "error", signal: AbortSignal.timeout(4000),
        headers: { Authorization: "Basic " + Buffer.from(key + ":x").toString("base64") }
      });
      if (!detail.ok) return fail(502, "provider");
      const result = await detail.json();
      if (result.id !== link.id) return fail(502, "provider");
      link = result;
    }
    const url = hostedUrl(link.url);
    if (!url) return fail(502, link.url ? "untrusted_url" : "missing_url");
    if (link.status !== "active" || link.amount !== cart.amount ||
        link.settings?.pix?.enabled !== pix || link.settings?.card?.enabled !== !pix ||
        link.settings?.boleto?.enabled !== false || link.settings?.requestAddress !== true)
      return fail(502, "provider");
    return res.status(200).json({ url });
  } catch { return fail(502, "provider"); }
}
