import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import { CreditCard, QrCode } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { quote, type Payment, type Shipping } from "@/data/checkout";

import { computeInstallments } from "@/lib/installments";
import { tokenizeCard } from "@/lib/beehiveCard";
import { getStoredUtmParams } from "@/hooks/useUtmCapture";
import { cn } from "@/lib/utils";
import { PersonalDataStep } from "@/components/checkout/PersonalDataStep";
import { ShippingStep } from "@/components/checkout/ShippingStep";
import { LunaHeader } from "@/components/checkout/luna/LunaHeader";
import { LunaTrustSection } from "@/components/checkout/luna/LunaTrustSection";
import { LunaAdviceBar } from "@/components/checkout/luna/LunaAdviceBar";
import { LunaCartSummary } from "@/components/checkout/luna/LunaCartSummary";

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const option = "flex items-center cursor-pointer gap-3 p-4 rounded-xl border has-[:checked]:border-[#235943] has-[:checked]:bg-[#f1f7f3]";

export default function Checkout() {
  const { items, couponApplied, couponCode, setIsCartOpen } = useCart();
  const [payment, pay] = useState<Payment>("pix");
  const [shipping, ship] = useState<Shipping>("pac");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [pix, setPix] = useState<{ qrCode: string; amount: number; orderId: string } | null>(null);
  const [cpf, setCpf] = useState("");
  const [copied, setCopied] = useState(false);
  const [installments, setInstallments] = useState(1);
  const [cardResult, setCardResult] = useState<{ status: string; orderId: string } | null>(null);
  const cardNumber = useRef<HTMLInputElement>(null);
  const cardName = useRef<HTMLInputElement>(null);
  const cardExpiry = useRef<HTMLInputElement>(null);
  const cardCvv = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const coupon = couponApplied ? couponCode : "";
  const selection = items.map(({ id, quantity, size, color }) => ({ id, quantity, size, color }));
  const order = (() => {
    try { return quote(selection, payment, shipping, coupon); }
    catch { return null; }
  })();
  const options = computeInstallments((order?.amount ?? 0) / 100);
  const paymentAmount = payment === "credit_card" ? Math.round(options[installments - 1].total * 100) : order?.amount ?? 0;
  const body = JSON.stringify({ items: selection, payment, shipping, coupon, expectedAmount: paymentAmount });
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
    if (payment === "pix" && cpf.replace(/\D/g, "").length !== 11) { setMessage("Informe os 11 dígitos do CPF."); return; }
    inFlight.current = true;
    setLoading(true);
    setMessage("");
    const controller = new AbortController();
    pending.current = controller;
    let timer: number | undefined;
    let submitted = false;
    try {
      let cardHash: string | undefined;
      if (payment === "credit_card") {
        if (document.documentElement.dataset.checkout !== "isolated") throw Error("checkout");
        const number = cardNumber.current?.value.replace(/\D/g, "") ?? "";
        const holderName = cardName.current?.value.trim() ?? "";
        const expiry = cardExpiry.current?.value.replace(/\D/g, "") ?? "";
        const cvv = cardCvv.current?.value ?? "";
        const expMonth = Number(expiry.slice(0, 2));
        const expYear = expiry.length === 4 ? 2000 + Number(expiry.slice(2)) : Number(expiry.slice(2));
        const now = new Date();
        if (!/^\d{13,19}$/.test(number) || !holderName || ![4, 6].includes(expiry.length) ||
            expMonth < 1 || expMonth > 12 || new Date(expYear, expMonth) <= now || !/^\d{3,4}$/.test(cvv)) {
          setMessage("Confira número, titular, validade e CVV.");
          return;
        }
        cardHash = await tokenizeCard({ number, holderName, expMonth, expYear, cvv }, paymentAmount, installments);
        if (cardNumber.current) cardNumber.current.value = "";
        if (cardExpiry.current) cardExpiry.current.value = "";
        if (cardCvv.current) cardCvv.current.value = "";
      }
      if (controller.signal.aborted) return;
      timer = window.setTimeout(() => controller.abort(), 23000);
      submitted = true;
      const response = await fetch("/api/pix", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...JSON.parse(body), person, address, cpf, tracking: getStoredUtmParams(), ...(cardHash && { cardHash, installments }) }),
        signal: controller.signal, redirect: "error", credentials: "omit",
      });
      const result = await response.json();
      if (payment === "pix" && response.ok && typeof result.qrCode === "string" && result.amount === order.amount && !controller.signal.aborted) {
        setPix(result);
        window.scrollTo(0, 0);
        return;
      }
      if (payment === "credit_card" && response.ok && result.orderId) {
        if (result.status === "refused") { setMessage("Cartão recusado. Confira os dados ou tente outro cartão."); return; }
        setCardResult(result);
        window.scrollTo(0, 0);
        return;
      }
      if (response.status === 409 || response.status === 400) {
        setMessage("Revise os itens e atualize o carrinho antes de continuar.");
        return;
      }
      if (payment === "pix" && result.error === "provider") {
        setMessage("A Beehive não conseguiu gerar o Pix. Tente novamente em instantes.");
        return;
      }
      throw Error();
    } catch {
      setMessage(payment === "pix" ? "Não foi possível gerar o Pix. Confira os dados e tente novamente." : submitted ? "Não foi possível confirmar o status do cartão. Consulte o atendimento antes de tentar novamente." : "Não foi possível autenticar o cartão. Confira os dados e tente novamente.");
      if (payment === "credit_card" && submitted) setCardResult({ status: "unknown", orderId: "" });
    } finally {
      window.clearTimeout(timer);
      inFlight.current = false;
      setLoading(false);
    }
  }

  const [currentStep, setStep] = useState(1);
  const [person, setPerson] = useState({ name: "", email: "", phone: "" });
  const { name, email, phone } = person;
  const [address, setAddress] = useState({ cep: "", street: "", number: "", neighborhood: "", complement: "", city: "", state: "" });
  const [fieldErrors, errors] = useState<Record<string,string>>({});
  function setCurrentStep(step: number) {
    setStep(step);
    errors({});
    setMessage("");
    window.scrollTo(0,0);
  }
  function handlePersonalChange(field: keyof typeof person, value: string) {
    if (field === "phone") value = value.replace(/\D/g,"").slice(0,11)
      .replace(/^(\d{2})(\d)/,"($1) $2").replace(/(\d{4,5})(\d{4})$/,"$1-$2");
    setPerson(prev => ({ ...prev, [field]: value }));
    errors(prev => ({ ...prev, [field]: "" }));
  }
  function handleAddressChange(field: keyof typeof address, value: string) {
    setAddress(prev => ({ ...prev, [field]: value }));
    errors(prev => ({ ...prev, [field]: "" }));
  }
  const [loadingCep, setLoadingCep] = useState(false);
  const [cepNotice, setCepNotice] = useState("");
  function handleCepChange(value: string) {
    const cep = value.replace(/\D/g,"").slice(0,8).replace(/^(\d{5})(\d)/,"$1-$2");
    if (cep === address.cep) return;
    setAddress({ cep, street: "", neighborhood: "", number: "", complement: "", city: "", state: "" });
    errors({});
    ship("pac");
    setCepNotice("");
    setLoadingCep(cep.length === 9);
  }
  useEffect(() => {
    const cep = address.cep.replace(/\D/g, "");
    if (cep.length !== 8) return;
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    fetch("https://viacep.com.br/ws/" + cep + "/json/", {
      signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer"
    }).then(async response => {
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!active) return;
      if (data.erro || !data.localidade || !data.uf) {
        setCepNotice("CEP não encontrado. Confira o número ou complete o endereço manualmente.");
        return;
      }
      setAddress(prev => prev.cep.replace(/\D/g, "") !== cep ? prev : ({
        ...prev, street: prev.street || data.logradouro || "",
        neighborhood: prev.neighborhood || data.bairro || "",
        city: prev.city || data.localidade, state: prev.state || data.uf
      }));
    }).catch(() => {
      if (active) setCepNotice("Consulta indisponível. Preencha o endereço manualmente.");
    }).finally(() => {
      window.clearTimeout(timeout);
      if (active) setLoadingCep(false);
    });
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, [address.cep]);

  function handleNextStep() {
    const issues: Record<string,string> = {};
    if (currentStep === 1) {
      if (name.trim().length < 2) issues.name = "Informe seu nome completo.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) issues.email = "Confira o e-mail.";
      if (cpf.replace(/\D/g, "").length !== 11) issues.cpf = "Informe os 11 dígitos do CPF.";
      if (phone.replace(/\D/g,"").length < 10) issues.phone = "Inclua o DDD.";
    } else {
      if (address.cep.length !== 9) issues.cep = "Confira o CEP.";
      for (const key of ["street","number","neighborhood","city"] as const) {
        if (!address[key].trim()) issues[key] = "Campo obrigatório.";
      }
      if (!/^[A-Z]{2}$/.test(address.state)) issues.state = "Informe a UF.";
    }
    if (Object.keys(issues).length) return errors(issues);
    setCurrentStep(currentStep + 1);
  }
  if (cardResult) return (
    <div className="min-h-screen bg-[#F9F6F1]">
      <LunaHeader />
      <main className="mx-auto max-w-lg p-6 space-y-3">
        <h1 className="text-xl font-bold">{cardResult.status === "paid" ? "Pagamento aprovado" : "Pagamento aguardando confirmação"}</h1>
        {cardResult.orderId && <p>Pedido {cardResult.orderId}</p>}
        {message && <p role="status">{message}</p>}
        <Link to="/" className="underline">Voltar à loja</Link>
      </main>
    </div>
  );

  if (pix) return (
    <div className="min-h-screen flex flex-col bg-[#F9F6F1]">
      <LunaAdviceBar />
      <LunaHeader />
      <main className="flex-1 container max-w-lg mx-auto px-4 py-6 space-y-4">
        <div className="text-center space-y-2">
          <QrCode size={36} className="mx-auto text-[#15202D]" />
          <h1 className="text-lg font-bold text-gray-900">PIX gerado com sucesso!</h1>
          <p className="text-xl font-bold text-[#15202D]">{money(pix.amount)}</p>
          <p className="text-xs text-gray-600">Escaneie o QR Code ou copie o código abaixo.</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <div className="flex justify-center">
            <div className="rounded-xl border-2 border-[#C2A063]/30 p-3">
              <QRCodeSVG value={pix.qrCode} size={200} level="M" title="QR Code do Pix" />
            </div>
          </div>
          <textarea readOnly aria-label="Pix Copia e Cola" value={pix.qrCode} className="w-full rounded-lg border bg-gray-50 p-3 text-xs font-mono" />
          <button type="button" className="w-full rounded-md bg-[#15202D] py-4 font-bold text-white uppercase"
            onClick={async () => {
              try { await navigator.clipboard.writeText(pix.qrCode); setCopied(true); }
              catch { setMessage("Selecione e copie o código no campo acima."); }
            }}>
            {copied ? "Código copiado!" : "Copiar código Pix"}
          </button>
          {message && <p role="status" className="text-sm">{message}</p>}
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-2 text-sm">
          <h2 className="font-bold">Como pagar com Pix</h2>
          <ol className="space-y-4">
            {[
              { title: "Abra o app do seu banco", instruction: "Entre na área Pix." },
              { title: "Escolha como pagar", instruction: "Se o QR Code estiver em outra tela, abra a câmera Pix no app do banco e escaneie. Se estiver no mesmo celular, toque em Copiar código Pix acima e cole o código na opção Pix Copia e Cola do banco." },
              { title: "Confira os dados", instruction: "Verifique o destinatário e se o valor é o mesmo exibido nesta tela." },
              { title: "Confirme o Pix", instruction: "Autorize o pagamento no app do banco e guarde o comprovante." },
            ].map(({ title, instruction }, index) => (
              <li key={title} className="flex items-start gap-3">
                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#15202D] font-bold text-white">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-gray-900">{title}</h3>
                  <p className="mt-1 leading-relaxed text-gray-600">{instruction}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-xs text-gray-600">Pedido {pix.orderId}</p>
        </div>
      </main>
    </div>
  );

  if (!order) return <main className="p-8 text-center space-y-4">
    <LunaHeader/>
    <p>{items.length ? "Confira as opções dos produtos no carrinho." : "Seu carrinho está vazio."}</p>
    {items.length > 0 && <button onClick={() => setIsCartOpen(true)}>Editar carrinho</button>}
    <Link to="/" className="block underline">Voltar à loja</Link>
  </main>;

  const shellClass = "min-h-screen flex flex-col bg-[#F9F6F1] font-['Montserrat',sans-serif]";
  const tabs = [
    { n: 1, label: "1. Dados" },
    { n: 2, label: "2. Entrega" },
    { n: 3, label: "3. Pagamento" },
  ];

  return (
    <div className={shellClass}>
      <LunaAdviceBar />
      <LunaHeader />

      <main className="flex-1 container max-w-5xl mx-auto px-4 py-6">
        <div className="flex flex-col md:flex-row gap-6">
          <div className="order-2 md:order-1 flex-1 min-w-0 space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
              <div className="flex border-b border-gray-200">
                {tabs.map((tab) => (
                  <button
                    key={tab.n}
                    type="button"
                    disabled={loading || tab.n > currentStep} onClick={() => tab.n < currentStep && setCurrentStep(tab.n)}
                    className={cn(
                      "flex-1 py-3 text-[11px] md:text-sm font-semibold transition-colors border-b-2",
                      currentStep === tab.n
                        ? "text-[#C2A063] border-[#C2A063]"
                        : "text-gray-400 border-transparent",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-4 md:p-6">
                {currentStep === 1 && (
                  <PersonalDataStep
                    name={name} email={email} phone={phone} cpf={cpf}
                    onCpfChange={value => {
                      setCpf(value.replace(/\D/g, "").slice(0, 11).replace(/^(\d{3})(\d)/, "$1.$2").replace(/(\.\d{3})(\d)/, "$1.$2").replace(/(\.\d{3}\.\d{3})(\d)/, "$1-$2"));
                      errors(prev => ({ ...prev, cpf: "" }));
                    }}
                    errors={fieldErrors} onChange={handlePersonalChange} onContinue={handleNextStep}
                  />
                )}
                {currentStep === 2 && (
                  <ShippingStep
                    values={address}
                    errors={fieldErrors}
                    loadingCep={loadingCep}
                    cepNotice={cepNotice}
                    addressVisible={address.cep.length === 9}
                    selectedShipping={shipping}
                    onCepChange={handleCepChange}
                    onChange={handleAddressChange}
                    onSelectShipping={id => ship(id === "sedex" ? "sedex" : "pac")}
                    onContinue={handleNextStep}
                    onBack={() => setCurrentStep(1)}
                  />
                )}
                {currentStep === 3 && (
                  <div className="space-y-4 text-sm">
          <fieldset disabled={loading} className="space-y-2">
            <legend className="text-lg font-semibold">Pagamento</legend>
            <span className="inline-flex rounded-full bg-green-700 px-3 py-1 text-xs font-bold text-white">5% de desconto no Pix</span>
            <label className={option}>
              <input type="radio" name="metodo" className="accent-[#976e2d]" checked={payment === "pix"} onChange={() => pay("pix")}/>
              <QrCode size={20}/><span className="flex-1">Pix</span>
            </label>
            <label className={option}>
              <input type="radio" name="metodo" className="accent-[#976e2d]" checked={payment === "credit_card"} onChange={() => pay("credit_card")}/>
              <CreditCard size={20}/><span className="flex-1">Cartão de crédito</span><strong>Até 12x</strong>
            </label>
          </fieldset>
          <div className="space-y-2">
            <p className="flex justify-between">Produtos<span>{money(order.subtotal)}</span></p>
            {order.discount > 0 && <p className="flex justify-between">Cupom {coupon}<span>− {money(order.discount)}</span></p>}
            {order.pixDiscount > 0 && <p className="flex justify-between">Desconto Pix<span>− {money(order.pixDiscount)}</span></p>}
            <p className="flex justify-between">Frete<span>{order.freight ? money(order.freight) : "Grátis"}</span></p>
            <p className="border-t pt-3 flex justify-between text-xl font-bold">Total<output>{money(paymentAmount)}</output></p>
          </div>
          {payment === "credit_card" && document.documentElement.dataset.checkout === "isolated" && <fieldset disabled={loading} className="space-y-3">
            <legend className="font-semibold">Dados do cartão</legend>
            <label className="block">Número do cartão
              <input ref={cardNumber} name="card-number" autoComplete="cc-number" inputMode="numeric" maxLength={23} className="mt-1 block w-full rounded-md border p-3" />
            </label>
            <label className="block">Nome no cartão
              <input ref={cardName} autoComplete="cc-name" maxLength={120} className="mt-1 block w-full rounded-md border p-3" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>Validade (MM/AA)
                <input ref={cardExpiry} inputMode="numeric" autoComplete="cc-exp" maxLength={7} className="mt-1 block w-full rounded-md border p-3" />
              </label>
              <label>CVV
                <input ref={cardCvv} type="password" inputMode="numeric" autoComplete="cc-csc" maxLength={4} className="mt-1 block w-full rounded-md border p-3" />
              </label>
            </div>
            <label className="block">Parcelamento
              <select value={installments} onChange={event => setInstallments(Number(event.target.value))} className="mt-1 block w-full rounded-md border p-3">
                {options.map(option => <option key={option.n} value={option.n}>
                  {option.n}x de {money(Math.round(option.installmentValue * 100))} {option.hasInterest ? "com juros" : "sem juros"}
                </option>)}
              </select>
            </label>
            {installments > 3 && <p>Juros de 2,99% ao mês. Total parcelado de {money(paymentAmount)}.</p>}
          </fieldset>}
          {payment === "credit_card" && document.documentElement.dataset.checkout !== "isolated" && <a href="/checkout" className="block underline">Reabrir checkout para pagar com cartão</a>}
          <button disabled={loading || (payment === "credit_card" && document.documentElement.dataset.checkout !== "isolated")} onClick={proceed} className="bg-[#976e2d] text-white rounded-xl w-full py-4 font-semibold disabled:opacity-60 flex justify-center items-center gap-2">
            {payment === "pix" ? (loading ? "Gerando Pix…" : "Finalizar compra") : (loading ? "Processando…" : "Pagar com cartão")}
          </button>
          {message && <p role="alert" className="text-red-800">{message}</p>}
          <p className="text-xs text-center text-slate-600">Compra única, sem assinatura ou cobrança automática.</p>

          <button disabled={loading} type="button" className="w-full text-gray-600" onClick={() => setCurrentStep(2)}>Voltar para entrega</button>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="order-1 md:order-2 min-w-0">
            <LunaCartSummary showShipping={address.cep.length === 9} items={items} subtotal={order.subtotal/100} shippingCost={order.freight/100}
              couponDiscount={order.discount/100} pixDiscount={currentStep === 3 ? order.pixDiscount / 100 : 0}
              total={(currentStep === 3 ? paymentAmount : order.subtotal - order.discount + order.freight) / 100}/>
            {currentStep === 3 && <div className="p-4 text-sm bg-white rounded-xl border mt-3 max-w-sm break-words">
              <strong>Conferir entrega</strong>
              <p>{name} · {phone}</p><p>{email}</p>
              <p>{address.street}, {address.number} {address.complement} · {address.neighborhood}</p>
              <p>{address.city} – {address.state} · {address.cep}</p>
            </div>}
          </div>
        </div>
      </main>
      <LunaTrustSection/>
    </div>
  );
}
