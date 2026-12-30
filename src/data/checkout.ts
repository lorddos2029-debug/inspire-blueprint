import { products, type Product } from "./products.ts";
import { standaloneProducts } from "./standaloneProducts.ts";
import { productCategories } from "./categoryProducts.ts";

type Selection = { id: number; quantity: number; color?: string; size?: string };
export type Payment = "pix" | "credit_card";
export type Shipping = "pac" | "sedex";

const catalogue = new Map<number, Product>();
for (const product of products) catalogue.set(product.id, product);
standaloneProducts.forEach((p, index) => {
  const id = 200 + index;
  catalogue.set(id, { ...p, id });
});
productCategories.forEach((category, group) => category.products.forEach((p, index) => {
  const id = 100 + group * 10 + index;
  if (!catalogue.has(id)) catalogue.set(id, { ...p, id, slug: p.slug ?? p.id });
}));

export function pixPrice(cents: number) {
  return Math.round(cents * 95 / 100);
}

function validOptions(item: Selection, product: Product) {
  const colors = product.colorVariants?.map(v => v.label) ?? [];
  const sizes = product.sizes ?? [];
  if (product.kitPicks) {
    const pieces = item.size?.split(" | ") ?? [];
    const choices = item.color?.split(" + ") ?? [];
    return pieces.length === product.kitPicks && choices.length === pieces.length &&
      pieces.every((piece, i) => colors.includes(choices[i]) &&
        sizes.some(size => piece === `Peça ${i + 1}: ${choices[i]} · ${size}`));
  }
  return (sizes.length ? sizes.includes(item.size ?? "") : !item.size) &&
    (colors.length ? colors.includes(item.color ?? "") : !item.color);
}

// Both sides calculate from the catalogue. A stale or tampered cart cannot set the price.
export function quote(items: Selection[], payment: Payment, shipping: Shipping, coupon: string) {
  if (!Array.isArray(items) || !items.length || items.length > 30 ||
      !["pix", "credit_card"].includes(payment) || !["pac", "sedex"].includes(shipping) ||
      !["", "BELACASA", "ALPHA5%", "ALPHA"].includes(coupon)) throw Error("cart");
  let subtotal = 0;
  const lines = items.map(item => {
    const p = catalogue.get(item.id);
    if (!p || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 ||
        !validOptions(item, p)) throw Error("item");
    const price = Math.round(100 * (p.sizePrices?.[item.size ?? ""] ?? p.price));
    subtotal += price * item.quantity;
    const options = [p.kitPicks ? undefined : item.color, item.size].filter(Boolean).join(" · ");
    const label = `${item.quantity}× ${p.name}${options ? " (" + options + ")" : ""}`;
    return { label, cents: price * item.quantity, image: p.colorVariants?.find(v => v.label === item.color)?.image ?? p.image };
  });
  const freight = shipping === "sedex" ? 1523 : 0;
  const discount = coupon ? Math.round(subtotal * 5 / 100) : 0;
  const base = subtotal - discount;
  const pixDiscount = payment === "pix" ? base - pixPrice(base) : 0;
  const amount = base - pixDiscount + freight;
  if (!Number.isSafeInteger(amount) || amount <= 0) throw Error("total");
  return { lines, subtotal, discount, pixDiscount, freight, amount };
}

export function hostedUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const provider = ["paybeehive.com.br", "beehivehub.io"].some(domain =>
      url.hostname === domain || url.hostname.endsWith("." + domain));
    if (url.protocol !== "https:" || !provider || url.port || url.username || url.password ||
        url.pathname.length <= 1 || url.search || url.hash) return null;
    return url.href;
  } catch { return null; }
}
