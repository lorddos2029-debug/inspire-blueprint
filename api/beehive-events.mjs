import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const shop = "https://www.belacasaoficial.online";
const txEndpoint = "https://api.conta.paybeehive.com.br/v1/transactions";

export default async function events(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();
  const { order, signature } = req.query ?? {};
  const key = process.env.BEEHIVE_SECRET_KEY?.trim();
  if (!key || typeof order !== "string" || !/^[a-f0-9-]{36}$/.test(order) ||
      typeof signature !== "string" || !/^[a-f0-9]{64}$/.test(signature)) return res.status(403).end();
  const expected = createHmac("sha256", key).update("purchase:" + order).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) return res.status(403).end();

  const event = req.body;
  if (event?.type !== "transaction" || event.data?.status !== "paid") return res.status(204).end();
  const transactionId = String(event.objectId ?? event.data?.id ?? "");
  if (!/^[0-9a-z-]{1,80}$/i.test(transactionId)) return res.status(400).end();
  const pixel = process.env.META_PIXEL_ID?.trim();
  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!token || !/^\d{10,25}$/.test(pixel ?? "")) return res.status(503).end();
  try {
    const details = await fetch(txEndpoint + "/" + transactionId, {
      headers: { Authorization: "Basic " + Buffer.from(key + ":x").toString("base64") },
      redirect: "error", signal: AbortSignal.timeout(6500),
    });
    if (!details.ok) return res.status(502).end();
    const transaction = await details.json();
    if (String(transaction.id) !== transactionId || transaction.status !== "paid" ||
        transaction.externalRef !== order || transaction.metadata?.order_id !== order ||
        transaction.metadata?.provider !== "BelaCasa") return res.status(204).end();

    const email = transaction.customer?.email?.trim().toLowerCase();
    const amount = transaction.paidAmount || transaction.amount;
    const paidAt = Math.floor(Date.parse(transaction.paidAt) / 1000);
    const now = Math.floor(Date.now() / 1000);
    if (!email || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isFinite(paidAt) ||
        paidAt > now + 120 || paidAt < now - 7 * 86400) return res.status(204).end();
    const meta = await fetch("https://graph.facebook.com/v25.0/" + pixel + "/events", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(6500),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ data: [{
        event_name: "Purchase",
        event_time: Math.min(paidAt, now),
        event_id: "beehive-purchase-" + transactionId,
        action_source: "website",
        event_source_url: shop + "/checkout",
        user_data: { em: [createHash("sha256").update(email).digest("hex")] },
        custom_data: { currency: "BRL", value: amount / 100, order_id: order },
      }] }),
    });
    if (!meta.ok || (await meta.json()).events_received !== 1) {
      console.warn("Meta purchase delivery failed", { status: meta.status });
      return res.status(502).end();
    }
    return res.status(204).end();
  } catch {
    console.warn("Purchase integration request failed");
    return res.status(502).end();
  }
}
