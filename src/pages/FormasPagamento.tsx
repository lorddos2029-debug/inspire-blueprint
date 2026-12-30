import Header from "@/components/store/Header";
import Footer from "@/components/store/Footer";

const FormasPagamento = () => (
  <div className="min-h-screen bg-background">
    <Header />
    <div className="container max-w-3xl mx-auto py-16 px-4 space-y-6">
      <h1 className="text-3xl font-bold text-foreground">Formas de Pagamento</h1>
      <p className="text-muted-foreground leading-relaxed">Você escolhe o meio de pagamento na loja e conclui a compra no site da Beehive. Os dados do cartão são preenchidos somente lá.</p>
      <div className="space-y-4">
        <div className="p-4 border border-border rounded-lg">
          <h3 className="font-semibold text-foreground">PIX</h3>
          <p className="text-muted-foreground">Pagamento instantâneo com 5% de desconto. Use o QR Code ou o código Pix na página da Beehive.</p>
        </div>
        <div className="p-4 border border-border rounded-lg">
          <h3 className="font-semibold text-foreground">Cartão de Crédito</h3>
          <p className="text-muted-foreground">Confira as bandeiras aceitas e as condições de parcelamento em até 12 vezes na página de pagamento.</p>
        </div>
      </div>
    </div>
    <Footer />
  </div>
);

export default FormasPagamento;
