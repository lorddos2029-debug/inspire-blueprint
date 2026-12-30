import test from "node:test";
import assert from "node:assert/strict";
import checkout from "../api/checkout.mjs";
import { quote, hostedUrl } from "../src/data/checkout.ts";
import { products } from "../src/data/products.ts";

const product = { id: 118, quantity: 1, size: "220 V" };
const body = { items: [product], payment: "pix", shipping: "pac", coupon: "", expectedAmount: 6641 };
const url = "https://checkout.paybeehive.com.br/payment-links/mock";
async function run(data, origin="https://store.invalid") {
  const res = { setHeader() {}, status(n) {this.code=n;return this;}, json(value) { this.body=value; } };
  await checkout({ method:"POST", headers:{ origin,host:"store.invalid","content-type":"application/json" },body:data },res);
  return res;
}

test("catalogue, variants, coupon and shipping", () => {
  for (const p of products) {
    const color = p.colorVariants?.[0]?.label, size = p.sizes?.[0];
    const item = p.kitPicks ?
      {id:p.id,quantity:1, color:color+" + "+color, size:"Peça 1: "+color+" · "+size+" | Peça 2: "+color+" · "+size} :
      {id:p.id,quantity:1,color,size};
    assert.equal(quote([item],"credit_card","pac","").amount,Math.round(p.price*100));
  }
  assert.equal(quote([product],"pix","pac","").amount,6641);
  assert.equal(quote([product],"credit_card","sedex","").amount,8513);
  assert.equal(quote([product],"credit_card","pac","BELACASA").amount,6640);
});
test("never redirects to lookalike domains or userinfo", () => {
  for (const value of ["javascript:alert()", "http://checkout.paybeehive.com.br/x", url+"?redirect=evil", "https://paybeehive.com.br.evil.test/x","https://evil@paybeehive.com.br/x"])
    assert.equal(hostedUrl(value),null);
});
test("hosted payment only, no payment credentials accepted", async t => {
  delete process.env.BEEHIVE_SECRET_KEY;
  assert.equal((await run(body)).code,503);
  process.env.BEEHIVE_SECRET_KEY="test-only";
  const calls=[];
  t.mock.method(globalThis,"fetch",async (endpoint,opts) => {
    assert.equal(endpoint,"https://api.conta.paybeehive.com.br/v1/payment-links");
    const request=JSON.parse(opts.body);
    calls.push(request);
    return Response.json({...request,id:1,status:"active",url});
  });
  assert.equal((await run(body,"https://evil.test")).code,403);
  for (const change of [{expectedAmount:1},{items:[{...product,price:1}]},{items:[{...product,quantity:-1}]},
    {items:[{...product,size:"unknown"}]}, {payment:"subscription"}, {card:"forbidden"}])
    assert.ok([400,409].includes((await run({...body,...change})).code));
  assert.equal(calls.length,0);
  assert.deepEqual((await run(body)).body,{url});
  assert.deepEqual((await run({...body,payment:"credit_card",expectedAmount:6990})).body,{url});
  assert.deepEqual(calls.map(r=>[r.amount,r.settings.pix.enabled,r.settings.card.enabled]),[[6641,true,false],[6990,false,true]]);
  assert.ok(calls.every(r=>r.title.includes("220 V") && r.settings.requestAddress));
});
test("provider errors do not leak to the browser", async t => {
  process.env.BEEHIVE_SECRET_KEY="test-only";
  t.mock.method(globalThis,"fetch",async () => Response.json({private:"no"},{status:401}));
  assert.deepEqual((await run(body)).body,{error:"provider"});
});
