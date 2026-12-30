import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CreditCard, ExternalLink, LockKeyhole, QrCode, Truck } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { hostedUrl, quote, type Payment, type Shipping } from "@/data/checkout";

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const option = "flex items-center cursor-pointer gap-3 p-4 rounded-xl border has-[:checked]:border-[#235943] has-[:checked]:bg-[#f1f7f3]";

export default function Checkout() {
  const { items, couponApplied, couponCode, setIsCartOpen } = useCart();
  const [payment, pay] = useState<Payment>("pix");
  const [shipping, ship] = useState<Shipping>("pac");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);
  const coupon = couponApplied ? couponCode : "";
  const selection = items.map(({ id, quantity, size, color }) => ({ id, quantity, size, color }));
  const order = (() => {
    try { return quote(selection, payment, shipping, coupon); }
    catch { return null; }
  })();
  const body = JSON.stringify({ items: selection, payment, shipping, coupon, expectedAmount: order?.amount });
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const restore = () => { inFlight.current = false; setLoading(false); };
    window.addEventListener("pageshow", restore);
    return () => {
      pending.current?.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, [body]);

  async function proceed() {
    if (inFlight.current || !order) return;
    inFlight.current = true;
    setLoading(true);
    setMessage("");
    const controller = new AbortController();
    pending.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 18000);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body, signal: controller.signal, redirect: "error", credentials: "omit",
      });
      const result = await response.json();
      const url = response.ok && hostedUrl(result.url);
      if (url && !controller.signal.aborted) {
        window.location.assign(url);
        return;
      }
      if (response.status === 409 || response.status === 400) {
        setMessage("Revise os itens e atualize o carrinho antes de continuar.");
        return;
      }
      throw Error();
    } catch {
      setMessage("Não foi possível abrir a página da Beehive. Nenhum pagamento foi feito aqui. Tente novamente mais tarde.");
    } finally {
      window.clearTimeout(timer);
      inFlight.current = false;
      setLoading(false);
    }
  }

  return <main className="min-h-screen bg-[#f6f5f0] text-[#233c32] pb-12">
    <header className="bg-white border-b">
      <div className="mx-auto max-w-5xl px-4 flex items-center justify-between h-24">
        <Link to="/" className="flex items-center gap-2 text-sm"><ArrowLeft size={17}/>Loja</Link>
        <Link to="/" className="absolute left-1/2 -translate-x-1/2">
          <img src="/logo-belacasa.png" alt="BelaCasa" className="h-32 w-32 object-contain"/>
        </Link>
        <LockKeyhole aria-label="Pagamento externo" size={21}/>
      </div>
    </header>
    <div className="mx-auto max-w-5xl px-4 pt-7 md:pt-10">
      <h1 className="text-2xl font-semibold mb-6">Finalizar compra</h1>
      {!order ? <section className="rounded-2xl bg-white border p-6 space-y-4">
        <p>{items.length ? "Algum item mudou. Remova-o e selecione as opções do produto novamente." : "Seu carrinho está vazio."}</p>
        {items.length > 0 && <button className="underline mr-4" onClick={() => setIsCartOpen(true)}>Revisar carrinho</button>}
        <Link className="underline" to="/">Voltar à loja</Link>
      </section> : <div className="grid gap-5 md:grid-cols-2 items-start text-sm">
        <section className="bg-white border rounded-2xl p-5 md:p-6">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-lg">Seu pedido</h2>
            <button disabled={loading} className="underline" onClick={() => setIsCartOpen(true)}>Editar</button>
          </div>
          <ul className="divide-y">
            {order.lines.map((line, index) => <li key={index} className="flex gap-3 py-4 items-center">
              <img src={line.image} alt="" className="h-14 w-14 object-contain"/>
              <span className="flex-1 break-words">{line.label}</span>
              <strong className="whitespace-nowrap">{money(line.cents)}</strong>
            </li>)}
          </ul>
          <fieldset disabled={loading} className="space-y-2">
            <legend className="text-lg font-semibold flex items-center gap-2"><Truck size={20}/>Entrega</legend>
            {(["pac", "sedex"] as const).map(id => <label className={option} key={id}>
              <input type="radio" name="frete" checked={shipping === id} onChange={() => ship(id)} className="accent-[#235943]"/>
              <span className="flex-1">{id === "pac" ? "PAC · 2 a 6 dias úteis" : "SEDEX · 1 a 3 dias úteis"}</span>
              <strong>{id === "pac" ? "Grátis" : money(1523)}</strong>
            </label>)}
          </fieldset>
        </section>
        <section className="bg-white border rounded-2xl p-5 md:p-6 space-y-5">
          <fieldset disabled={loading} className="space-y-2">
            <legend className="text-lg font-semibold">Pagamento</legend>
            <label className={option}>
              <input type="radio" name="metodo" className="accent-[#235943]" checked={payment === "pix"} onChange={() => pay("pix")}/>
              <QrCode size={20}/><span className="flex-1">Pix</span><strong>5% de desconto</strong>
            </label>
            <label className={option}>
              <input type="radio" name="metodo" className="accent-[#235943]" checked={payment === "credit_card"} onChange={() => pay("credit_card")}/>
              <CreditCard size={20}/><span className="flex-1">Cartão de crédito</span><strong>Até 12x</strong>
            </label>
          </fieldset>
          <div className="space-y-2">
            <p className="flex justify-between">Produtos<span>{money(order.subtotal)}</span></p>
            {order.discount > 0 && <p className="flex justify-between">Cupom {coupon}<span>− {money(order.discount)}</span></p>}
            {order.pixDiscount > 0 && <p className="flex justify-between">Desconto Pix<span>− {money(order.pixDiscount)}</span></p>}
            <p className="flex justify-between">Frete<span>{order.freight ? money(order.freight) : "Grátis"}</span></p>
            <p className="border-t pt-3 flex justify-between text-xl font-bold">Total<output>{money(order.amount)}</output></p>
          </div>
          <p>Informe seu endereço e conclua o pagamento na página da Beehive. Confira o valor e o destinatário antes de confirmar.</p>
          <button disabled={loading} onClick={proceed} className="bg-[#235943] text-white rounded-xl w-full py-4 font-semibold disabled:opacity-60 flex justify-center items-center gap-2">
            {loading ? "Abrindo a Beehive…" : "Continuar na Beehive"}<ExternalLink size={17}/>
          </button>
          {message && <p role="alert" className="text-red-800">{message}</p>}
          <p className="text-xs text-center text-slate-600">Compra única, sem assinatura ou cobrança automática.</p>
        </section>
      </div>}
    </div>
  </main>;
}
