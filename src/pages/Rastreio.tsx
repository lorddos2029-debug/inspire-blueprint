import { Link } from "react-router-dom";
import Header from "@/components/store/Header";
import Footer from "@/components/store/Footer";

export default function Rastreio() {
  return <div className="min-h-screen bg-background">
    <Header />
    <main className="container max-w-2xl mx-auto py-16 px-5 space-y-6">
      <h1 className="text-3xl font-bold">Rastrear pedido</h1>
      <p>Use o código de rastreamento recebido por e-mail após o envio. Se a entrega for por PAC ou SEDEX, consulte o código diretamente nos Correios.</p>
      <a className="inline-flex bg-primary text-primary-foreground rounded-xl py-3 px-5" href="https://rastreamento.correios.com.br/" rel="noreferrer">Rastrear nos Correios</a>
      <p>Não recebeu o código? <Link className="underline" to="/central-de-ajuda">Acesse a Central de Ajuda</Link>.</p>
    </main>
    <Footer />
  </div>;
}
