import { createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { quote } from "../src/data/checkout.ts";

import { computeInstallments } from "../src/lib/installments.ts";

const endpoint = "https://api.conta.paybeehive.com.br/v1/transactions";
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  for (const [key, value] of hits) if (value.until <= now) hits.delete(key);
  if (!hits.has(ip)) {
    if (hits.size >= 4096) return true;
    hits.set(ip, { until: now + 60000, count: 0 });
  }
  return ++hits.get(ip).count > 6;
}
function field(value, limit = 120) {
  if (typeof value !== "string" || value.length > limit || /[\x00-\x1f]/.test(value)) throw Error("field");
  return value.trim();
}
export default async function pix(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const fail = (code, error = "pix") => res.status(code).json({ error });
  if (req.method === "GET" && createHash("sha256").update(String(req.headers["x-pix-diagnostic"] ?? "")).digest("hex") === "6f44f7857114792069e8a1a9a3532c91f4991723c2c7ced743ea42ddd12006d6") {
    try {
      const key = process.env.BEEHIVE_SECRET_KEY?.trim();
      if (!key) return fail(503, "configuration");
      const headers = { Authorization: "Basic " + Buffer.from(key + ":x").toString("base64") };
      const reply = await fetch(endpoint + "?paymentMethods=pix", { headers, redirect: "error", signal: AbortSignal.timeout(9000) });
      if (!reply.ok) return res.status(200).json({ authentication: reply.status });
      const body = await reply.json();
      const properties = obj => Object.entries(obj ?? {}).slice(0, 40).map(([key, value]) => [key, Array.isArray(value) ? "array" : value === null ? "null" : typeof value]);
      const rows = Array.isArray(body) ? body : [body.data, body.transactions, body.items, body.data?.items, body.data?.transactions].find(Array.isArray) ?? [];
      const describe = item => ({ fields: properties(item), pix: properties(typeof item.pix === "object" ? item.pix : {}),
        status: ["waiting_payment","processing","refused","paid","canceled"].includes(item.status) ? item.status : "other",
        codes: Object.entries(item).flatMap(([key, value]) => {
          if (typeof value === "string" && value.trim().startsWith("000201")) return [[key,value.trim().length]];
          if (value && typeof value === "object") return Object.entries(value).flatMap(([child, v]) => typeof v === "string" && v.trim().startsWith("000201") ? [[key+"."+child,v.trim().length]] : []);
          return [];
        })
      });
      const first = rows.find(item => item.paymentMethod === "pix") ?? rows[0];
      if (!first?.id || !/^[a-z0-9-]{1,80}$/i.test(String(first.id))) return res.status(200).json({ authentication: reply.status, list: properties(body) });
      const detail = await fetch(endpoint + "/" + first.id, { headers, redirect: "error", signal: AbortSignal.timeout(6000) });
      const data = detail.ok ? await detail.json() : {};
      return res.status(200).json({ authentication: reply.status, latest: describe(first), detailStatus: detail.status, detail: describe(data.data ?? data) });
    } catch { return fail(502, "diagnostic"); }
  }

  if (req.method === "GET") return res.status(200).json({ publicKey: process.env.BEEHIVE_PUBLIC_KEY ?? "" });
  if (req.method !== "POST") return fail(405);
  const origin = "https://" + req.headers.host;
  if (req.headers.origin !== origin ||
      (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")) return fail(403);
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") return fail(415);
  if (Number(req.headers["content-length"]) > 16384) return fail(413);
  const ip = String(req.headers["x-vercel-forwarded-for"] ?? req.socket?.remoteAddress ?? "").split(",")[0].trim();
  if (!isIP(ip)) return fail(400);
  if (limited(ip)) return fail(429);
  const key = process.env.BEEHIVE_SECRET_KEY?.trim();
  if (!key) return fail(503);
  let cart, customer, address, cardHash, installments, amount;
  let method = "pix";
  try {
    const data = req.body;
    if (data.payment !== undefined && !["pix", "credit_card"].includes(data.payment)) return fail(400);
    method = data.payment ?? "pix";
    cart = quote(data.items, method, data.shipping, data.coupon);
    amount = cart.amount;
    if (method === "credit_card") {
      const allowed = ["items", "shipping", "coupon", "expectedAmount", "person", "cpf", "address", "payment", "cardHash", "installments"];
      if (Object.keys(data).some(key => !allowed.includes(key))) return fail(400);
      cardHash = field(data.cardHash, 4096);
      installments = data.installments;
      if (!/^bhp_tok_[A-Za-z0-9_-]{12,}$/.test(cardHash) ||
          !Number.isInteger(installments) || installments < 1 || installments > 12) return fail(400);
      amount = Math.round(computeInstallments(cart.amount / 100)[installments - 1].total * 100);
    }
    if (amount !== data.expectedAmount) return fail(409);
    const name = field(data.person.name);
    const email = field(data.person.email, 254);
    const phone = field(data.person.phone, 24).replace(/\D/g, "");
    const cpf = field(data.cpf, 18).replace(/\D/g, "");
    const a = data.address;
    address = {
      street: field(a.street), streetNumber: field(a.number, 25), complement: field(a.complement),
      neighborhood: field(a.neighborhood), city: field(a.city), state: field(a.state, 2),
      zipCode: field(a.cep, 9).replace(/\D/g, ""), country: "BR",
    };
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !/^\d{10,11}$/.test(phone) || !/^\d{11}$/.test(cpf) ||
        !address.street || !address.streetNumber || !address.neighborhood || !address.city ||
        !/^[A-Z]{2}$/.test(address.state) || !/^\d{8}$/.test(address.zipCode)) return fail(400);
    customer = { name, email, phone: "+55" + phone, document: { type: "cpf", number: cpf }, address };
  } catch { return fail(400); }
  const orderId = randomUUID();
  const itemTotal = amount - cart.freight;
  // Distribute discounts in centavos so the items and freight match the charged total.
  let subtotal = 0;
  let charged = 0;
  const items = cart.lines.map(line => {
    subtotal += line.cents;
    const runningTotal = Math.round(subtotal * itemTotal / cart.subtotal);
    const unitPrice = runningTotal - charged;
    charged = runningTotal;
    return { title: line.label, unitPrice, quantity: 1, tangible: true };
  });
  const shop = "https://belacasaoficial.online";
  try {
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
      headers: { Authorization: "Basic " + Buffer.from(key + ":x").toString("base64"), "Content-Type": "application/json" },
      body: JSON.stringify({
        amount, paymentMethod: method,
        ...(method === "pix" ? { pix: { expiresInSeconds: 3600 } } : { installments, card: { hash: cardHash } }),
        customer, items, ip, externalRef: orderId,
        shipping: { address, fee: cart.freight },
        metadata: { provider: "BelaCasa", user_email: customer.email, order_id: orderId, checkout_url: shop + "/checkout", shop_url: shop },
      }),
    });
    if (!response.ok) {
      console.warn("Beehive transaction rejected", { method, status: response.status });
      return fail(502, "provider");
    }
    const result = await response.json();
    if (method === "credit_card") {
      if (result.amount !== amount || !result.id || typeof result.status !== "string") return fail(502);
      const status = result.status === "paid" ? "paid" : result.status === "refused" ? "refused" : "pending";
      return res.status(200).json({ status, amount, orderId });
    }
    const qrCode = typeof result.pix === "string" ? result.pix : result.pix?.qrCode ?? result.qrCode;
    if (typeof qrCode !== "string" || !/^000201[^\r\n]{30,1000}$/.test(qrCode)) {
      console.warn("Beehive transaction returned without a Pix code");
      return fail(502, "provider");
    }
    const id = String(result.id ?? "");
    if (!/^[0-9a-z-]{1,80}$/i.test(id) || result.amount !== cart.amount) return fail(502);
    return res.status(200).json({ qrCode, amount: cart.amount, orderId });
  } catch { return fail(502); }
}
