import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CartProvider } from "@/contexts/CartContext";
import CartDrawer from "@/components/store/CartDrawer";
import { useUtmCapture } from "@/hooks/useUtmCapture";
import ScrollToTop from "@/components/ScrollToTop";
import Index from "./pages/Index.tsx";

// Lazy-load todas as outras rotas para reduzir o bundle inicial
const Checkout = lazy(() => import("./pages/Checkout.tsx"));
const ProductPage = lazy(() => import("./pages/ProductPage.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const SobreNos = lazy(() => import("./pages/SobreNos.tsx"));
const PoliticaPrivacidade = lazy(() => import("./pages/PoliticaPrivacidade.tsx"));
const TermosUso = lazy(() => import("./pages/TermosUso.tsx"));
const TrabalheConosco = lazy(() => import("./pages/TrabalheConosco.tsx"));
const CentralAjuda = lazy(() => import("./pages/CentralAjuda.tsx"));
const TrocasDevolucoes = lazy(() => import("./pages/TrocasDevolucoes.tsx"));
const PrazoEntrega = lazy(() => import("./pages/PrazoEntrega.tsx"));
const FormasPagamento = lazy(() => import("./pages/FormasPagamento.tsx"));
const Rastreio = lazy(() => import("./pages/Rastreio.tsx"));

const queryClient = new QueryClient();

const PageFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <div className="h-8 w-8 border-2 border-foreground border-t-transparent rounded-full animate-spin" />
  </div>
);

const AppContent = () => {
  useUtmCapture();
  return (
    <CartProvider>
      <ScrollToTop />
      <CartDrawer />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/produto/:slug" element={<ProductPage />} />
          <Route
            path="/bicicleta"
            element={<ProductPage slugOverride="bicicleta-bike-ergometrica-spinning-academia-fitness-profissional-120kg" />}
          />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/sobre-nos" element={<SobreNos />} />
          <Route path="/politica-de-privacidade" element={<PoliticaPrivacidade />} />
          <Route path="/termos-de-uso" element={<TermosUso />} />
          <Route path="/trabalhe-conosco" element={<TrabalheConosco />} />
          <Route path="/central-de-ajuda" element={<CentralAjuda />} />
          <Route path="/trocas-e-devolucoes" element={<TrocasDevolucoes />} />
          <Route path="/prazo-de-entrega" element={<PrazoEntrega />} />
          <Route path="/formas-de-pagamento" element={<FormasPagamento />} />
          <Route path="/rastreio" element={<Rastreio />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </CartProvider>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
