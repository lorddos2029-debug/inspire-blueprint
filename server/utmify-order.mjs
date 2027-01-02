const trackingKeys = ["src", "sck", "utm_source", "utm_campaign", "utm_medium", "utm_content", "utm_term"];
export function utmTracking(source) {
  return Object.fromEntries(trackingKeys.map(key => [
    key, typeof source?.[key] === "string" ? source[key].trim().slice(0, 80) || null : null,
  ]));
}

function timestamp(value) {
  const date = new Date(value ?? "");
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 19).replace("T", " ") : null;
}

export async function sendUtmify(transaction, orderId, status, tracking) {
  const token = process.env.UTMIFY_API_TOKEN?.trim();
  const total = transaction.amount;
  const createdAt = timestamp(transaction.createdAt);
  const approvedDate = status === "paid" ? timestamp(transaction.paidAt) : null;
  const { customer, items } = transaction;
  if (!token || !createdAt || (status === "paid" && !approvedDate) ||
      !Number.isSafeInteger(total) || total <= 0 || !customer?.name || !customer?.email ||
      !Array.isArray(items) || !items.length) return false;
  const gatewayFee = [transaction.fee?.estimatedFee, transaction.fee?.fixedAmount]
    .find(value => Number.isSafeInteger(value) && value >= 0 && value <= total) ?? 0;
  const payload = {
    orderId, platform: "BelaCasa", paymentMethod: transaction.paymentMethod, status, createdAt,
    approvedDate, refundedAt: null,
    customer: { name: customer.name, email: customer.email, phone: customer.phone || null,
      document: customer.document?.number || null, country: "BR" },
    products: items.map((item, index) => ({
      id: String(item.externalRef ?? item.id ?? (index + 1)), name: item.title,
      planId: null, planName: null, quantity: item.quantity, priceInCents: item.unitPrice,
    })),
    trackingParameters: utmTracking(tracking),
    commission: { totalPriceInCents: total, gatewayFeeInCents: gatewayFee,
      userCommissionInCents: total - gatewayFee, currency: "BRL" },
  };
  try {
    const response = await fetch("https://api.utmify.com.br/api-credentials/orders", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { "Content-Type": "application/json", "x-api-token": token },
      body: JSON.stringify(payload),
    });
    if (!response.ok) console.warn("UTMify order delivery failed", { status: response.status, orderStatus: status });
    return response.ok;
  } catch {
    console.warn("UTMify order request failed", { orderStatus: status });
    return false;
  }
}
