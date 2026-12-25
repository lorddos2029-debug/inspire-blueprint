import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { products, type Product } from "@/data/products";
import { supabase } from "@/integrations/supabase/client";
import { productCategories } from "@/data/categoryProducts";
import { standaloneProducts } from "@/data/standaloneProducts";
import { useCart } from "@/contexts/CartContext";
import { Button } from "@/components/ui/button";
import Header from "@/components/store/Header";
import Footer from "@/components/store/Footer";
import ExitIntentPopup from "@/components/store/ExitIntentPopup";
import ProductDescription from "@/components/store/ProductDescription";
import ProductDetails from "@/components/store/ProductDetails";
import ProductReviews from "@/components/store/ProductReviews";
import ProductGallery from "@/components/store/ProductGallery";
import PaymentStrip from "@/components/store/PaymentStrip";
import { getReviewsForProduct } from "@/data/reviews";
import ProductFAQ from "@/components/store/ProductFAQ";

import {
  Truck,
  RefreshCw,
  ArrowRight,
  ChevronDown,
  Check,
  ShieldCheck,
  Minus,
  Plus,
} from "lucide-react";
import "./ProductPage.css";

type Track = (action: string, event: string, details: Record<string, unknown>) => void;
const analytics = window as Window & { fbq?: Track; utmify?: Track };

const fallbackCategoryProducts: Product[] = productCategories.flatMap((category, categoryIndex) =>
  category.products.map((product, productIndex) => ({
    id: 100 + categoryIndex * 10 + productIndex,
    name: product.name,
    slug: product.slug || `${product.id}`,
    price: product.price,
    originalPrice: product.originalPrice,
    image: product.image,
    images: [product.image],
    tag: product.tag,
    description: `${product.name} com acabamento premium, visual elegante e proposta versátil para o dia a dia.`,
    sizes: [],
    colorVariants: [],
  })),
);

const fallbackStandaloneProducts: Product[] = standaloneProducts.map((product, index) => ({
  id: 200 + index,
  name: product.name,
  slug: product.slug,
  price: product.price,
  originalPrice: product.originalPrice,
  image: product.image,
  images: product.images && product.images.length > 0 ? product.images : [product.image],
  tag: product.tag,
  description: `${product.name} com design sofisticado e excelente custo-benefício para complementar o visual.`,
  sizes: [],
  colorVariants: [],
}));

const fallbackProducts: Product[] = [...fallbackCategoryProducts, ...fallbackStandaloneProducts];

interface ProductPageProps {
  /** Permite renderizar a página em uma rota dedicada (ex.: /bicicleta) */
  slugOverride?: string;
}

const ProductPage = ({ slugOverride }: ProductPageProps) => {
  const params = useParams();
  const slug = slugOverride ?? params.slug;
  return <ProductView key={slug} slug={slug} />;
};

const ProductView = ({ slug }: { slug?: string }) => {
  const mainProduct = [...products].reverse().find((p) => p.slug === slug);
  const product: Product | undefined = mainProduct || fallbackProducts.find((p) => p.slug === slug);
  const { addItem } = useCart();
  const navigate = useNavigate();
  const [selectedImage, setSelectedImage] = useState(0);
  const [missingPhotos, setMissingPhotos] = useState<string[]>([]);
  const [selectedSize, setSelectedSize] = useState<string | null>(
    product?.sizes && (product.sizes.length === 1 || product.sizePrices)
      ? product.sizes[0]
      : null
  );
  const [selectedColor, setSelectedColor] = useState<number>(0);
  const [quantity, setQuantity] = useState(1);
  const [showSizeError, setShowSizeError] = useState(false);
  /** Kit com N peças: cada peça tem cor (por imagem) + tamanho */
  const picksCount = product?.kitPicks ?? 0;
  const [picks, setPicks] = useState<{ color: number | null; size: string | null }[]>(
    () => Array.from({ length: Math.max(picksCount, 0) }, () => ({ color: 0, size: null })),
  );
  const [showPicksError, setShowPicksError] = useState(false);
  const [openColorSlot, setOpenColorSlot] = useState<number | null>(null);

  const updatePick = (idx: number, patch: Partial<{ color: number | null; size: string | null }>) => {
    setPicks((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
    setShowPicksError(false);
  };

  const addItemWithQuantity = (
    item: Parameters<typeof addItem>[0],
    options?: { silent?: boolean },
  ) => {
    const amount = Math.max(1, quantity);
    for (let i = 0; i < amount; i += 1) {
      addItem(item, { silent: options?.silent || i < amount - 1 });
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    if (slug) {
      try { sessionStorage.setItem("last_product_slug", slug); } catch { /* O armazenamento pode estar bloqueado pelo navegador. */ }
    }
  }, [product, slug]);

  useEffect(() => {
    if (product && analytics.fbq) {
      analytics.fbq('track', 'ViewContent', {
        content_ids: [String(product.id)],
        content_name: product.name,
        content_type: 'product',
        value: product.sizePrices?.[product.sizes?.[0] ?? ''] ?? product.price,
        currency: 'BRL',
      });
    }
    // Track funnel step "produto"
    if (product) {
      try {
        let sid = sessionStorage.getItem('checkout_session_id');
        if (!sid) { sid = crypto.randomUUID(); sessionStorage.setItem('checkout_session_id', sid); }
        supabase.from('checkout_events').insert({
          session_id: sid,
          step: 'produto',
          product_id: String(product.slug || product.id),
          page: 'product',
        }).then(() => {}, (e) => console.error('Track produto error:', e));
      } catch (e) { console.error('Track produto error:', e); }
    }
  }, [product]);

  if (!product) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-20 text-center">
          <h1 className="text-2xl font-bold text-foreground mb-4">Produto não encontrado</h1>
          <Link to="/">
            <Button>Voltar à Loja</Button>
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  const baseImages = product.images?.length ? product.images : [product.image];
  const variantImagesExtra = (product.colorVariants || [])
    .map((v) => v.image)
    .filter((img): img is string => !!img && !baseImages.includes(img));
  const images = Array.from(new Set([...baseImages, ...variantImagesExtra])).filter((url) => !missingPhotos.includes(url));
  const activeImage = Math.max(0, Math.min(selectedImage, images.length - 1));
  const formatPrice = (value: number) =>
    value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const currentPrice =
    selectedSize && product.sizePrices?.[selectedSize]
      ? product.sizePrices[selectedSize]
      : product.price;

  const discount = product.originalPrice
    ? Math.round(((product.originalPrice - currentPrice) / product.originalPrice) * 100)
    : 0;

  const reviews = mainProduct ? getReviewsForProduct(product.id) : null;
  const summary = product.description?.split("\n")[0].split(/(?<=[.!?])\s+/)[0];
  const sizeLabel = product.sizeLabel || "Tamanho";
  const selectionHint = sizeLabel === "Tamanho" ? "o tamanho" : "a " + sizeLabel.toLowerCase();

  /**
   * Adiciona o produto à sacola.
   * @param goToCheckout quando true, leva direto ao checkout (compra em 1 clique)
   */
  const handleAddToCart = (goToCheckout = false) => {
    const needsSize = product.sizes && product.sizes.length > 0;
    const needsColor = product.colorVariants && product.colorVariants.length > 0;

    const failValidation = () => {
      setShowSizeError(true);
      toast.error(`Selecione ${selectionHint} antes de continuar`);
      document
        .getElementById("variant-selector")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    };

    if (picksCount > 0) {
      const incomplete = picks.some((p) => p.color === null || !p.size);
      if (incomplete) {
        setShowPicksError(true);
        toast.error(`Escolha a estampa e o tamanho das ${picksCount} peças`);
        document.getElementById("variant-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const description = picks
        .map((p, i) => `Peça ${i + 1}: ${product.colorVariants?.[p.color!]?.label} · ${p.size}`)
        .join(" | ");
      addItemWithQuantity({
        id: product.id,
        name: product.name,
        price: product.price,
        originalPrice: product.originalPrice,
        image: product.colorVariants?.[picks[0].color!]?.image || product.image,
        images: picks.map((p) => product.colorVariants?.[p.color!]?.image || product.image),
        tag: product.tag,
        size: description,
        color: picks.map((p) => product.colorVariants?.[p.color!]?.label).join(" + "),
      }, { silent: goToCheckout });
      if (goToCheckout) navigate("/checkout");
      return;
    }

    if (needsSize && !selectedSize) { failValidation(); return; }

    const selectedColorLabel = needsColor
      ? product.colorVariants[selectedColor]?.label
      : undefined;

    // Facebook Pixel - AddToCart (InitiateCheckout é disparado ao entrar no /checkout)
    if (analytics.fbq) {
      analytics.fbq('track', 'AddToCart', {
        content_ids: [String(product.id)],
        content_name: product.name,
        content_type: 'product',
        value: currentPrice,
        currency: 'BRL',
        num_items: 1,
      });
    }

    // UTMIFY - AddToCart
    if (analytics.utmify) {
      analytics.utmify('track', 'AddToCart', {
        value: currentPrice,
        currency: 'BRL',
      });
    }

    const selectedVariantImage = needsColor && product.colorVariants[selectedColor]?.image
      ? product.colorVariants[selectedColor].image
      : product.image;

    addItemWithQuantity({
      id: product.id,
      name: product.name,
      price: currentPrice,
      originalPrice: product.originalPrice,
      image: selectedVariantImage,
      tag: product.tag,
      size: selectedSize || undefined,
      color: selectedColorLabel,
    }, { silent: goToCheckout });

    if (goToCheckout) navigate("/checkout");
  };

  const offer = (
    <div className="offer">
      {discount > 0 && (
        <div className="old-price"><s>{formatPrice(product.originalPrice!)}</s><span>{discount}% OFF</span></div>
      )}
      <p className="price" aria-live="polite">{formatPrice(currentPrice)}</p>
    </div>
  );

  const buy = (
    <button className="buy" onClick={() => handleAddToCart(true)}>
      COMPRAR AGORA <ArrowRight size={16} aria-hidden="true" />
    </button>
  );

  return (
    <div className="product-store">
      <Header productPage />
      <main className="product-content">
        <div className="product-overview">
          {images.length ? (
            <ProductGallery images={images} name={product.name} index={activeImage} onChange={setSelectedImage}
              onMissing={(url) => setMissingPhotos((prev) => prev.includes(url) ? prev : [...prev, url])} />
          ) : (
            <div className="product-gallery rounded border border-border bg-secondary p-8 text-center text-sm" role="status">
              Fotos indisponíveis no momento
            </div>
          )}
          <section className="product-intro">
            {reviews && (
              <a className="rating-link" href="#avaliacoes">
                <span aria-hidden="true">★★★★★</span>
                <strong>{reviews.avg.toFixed(1).replace(".", ",")}</strong>
                ({reviews.total.toLocaleString("pt-BR")} avaliações)
              </a>
            )}
            <h1>{product.name}</h1>
            {summary && <p className="summary">{summary}</p>}
            {offer}

            <div className="options">
              {picksCount > 0 && product.colorVariants && product.sizes ? (
                <div id="variant-selector" className="w-full min-w-0 max-w-full space-y-4">
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-foreground">
                      Personalize seu kit
                    </p>
                    <span className="text-[11px] font-bold text-muted-foreground">
                      {picksCount} peças
                    </span>
                  </div>

                  {showPicksError && (
                    <p className="text-xs font-semibold text-destructive">
                      ⚠ Escolha a estampa e o tamanho das {picksCount} peças
                    </p>
                  )}

                  {picks.map((pick, slot) => {
                    const unlocked =
                      slot === 0 ||
                      (picks[slot - 1].color !== null && !!picks[slot - 1].size);
                    if (!unlocked) return null;

                    const current =
                      pick.color !== null ? product.colorVariants![pick.color] : null;
                    const isOpen = openColorSlot === slot;

                    return (
                      <div
                        key={slot}
                        className="w-full min-w-0 max-w-full rounded-lg border border-border bg-background p-3 sm:p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="min-w-0 break-words [overflow-wrap:anywhere] text-[13px] font-bold text-foreground">
                            Peça {slot + 1}
                            {current && (
                              <span className="font-normal text-muted-foreground">
                                {" "}· {current.label}
                              </span>
                            )}
                          </p>
                        </div>

                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenColorSlot(isOpen ? null : slot)}
                          className={`w-full min-w-0 max-w-full flex items-center gap-3 rounded-md border p-2 text-left transition ${
                            isOpen
                              ? "border-foreground"
                              : "border-border hover:border-muted-foreground"
                          }`}
                        >
                          {current?.image && (
                            <img
                              src={current.image}
                              alt={current.label}
                              className="size-11 rounded object-cover flex-shrink-0"
                            />
                          )}
                          <span className="flex-1 min-w-0">
                            <span className="block text-[12px] text-muted-foreground">
                              Cor:
                            </span>
                            <span className="block min-w-0 truncate text-sm font-bold text-foreground">
                              {current ? current.label : "Selecione"}
                            </span>
                          </span>
                          <ChevronDown
                            className={`size-4 transition-transform ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="grid w-full min-w-0 grid-cols-1 min-[380px]:grid-cols-2 gap-2">
                            {product.colorVariants!.map((variant, idx) => (
                              <button
                                type="button"
                                key={idx}
                                onClick={() => {
                                  updatePick(slot, { color: idx });
                                  setOpenColorSlot(null);
                                  const imgIdx = images.findIndex(
                                    (img) => img === variant.image,
                                  );
                                  if (imgIdx >= 0) setSelectedImage(imgIdx);
                                }}
                                className={`min-w-0 flex items-center gap-2 rounded-md border p-1.5 text-left transition ${
                                  pick.color === idx
                                    ? "border-foreground"
                                    : "border-border hover:border-muted-foreground"
                                }`}
                              >
                                {variant.image && (
                                  <img
                                    src={variant.image}
                                    alt={variant.label}
                                    className="size-10 rounded object-cover flex-shrink-0"
                                  />
                                )}
                                <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] text-[11px] font-medium leading-tight">
                                  {variant.label}
                                </span>
                                {pick.color === idx && <Check className="size-4" />}
                              </button>
                            ))}
                          </div>
                        )}

                        <div>
                          <p className="max-w-full break-words [overflow-wrap:anywhere] text-[13px] text-foreground">
                            Tamanho:
                            <span className="font-bold">
                              {" "}{pick.size || "Selecione"}
                            </span>
                          </p>
                          <div className="mt-2 flex w-full max-w-full flex-wrap gap-2">
                            {product.sizes!.map((size) => (
                              <button
                                type="button"
                                key={size}
                                onClick={() => updatePick(slot, { size })}
                                aria-pressed={pick.size === size}
                                className="choice"
                              >
                                {size}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

              ) : (
                <div id="variant-selector">
                  {!!product.sizes?.length && (
                    <fieldset>
                      <legend>{sizeLabel}</legend>
                      <div className="choices">
                        {product.sizes.map((size) => (
                          <button key={size} className="choice" aria-pressed={size === selectedSize}
                            onClick={() => { setSelectedSize(size); setShowSizeError(false); }}>
                            {size}
                            {(product.sizePrices || product.sizes?.length === 1) && (
                              <small>{formatPrice(product.sizePrices?.[size] ?? product.price)}</small>
                            )}
                          </button>
                        ))}
                      </div>
                      {showSizeError && <p role="alert" className="mt-2 text-xs text-destructive">Selecione {selectionHint}</p>}
                    </fieldset>
                  )}
                  {!!product.colorVariants?.length && (
                    <fieldset>
                      <legend>Cor <span>· {product.colorVariants[selectedColor]?.label}</span></legend>
                      <div className="colors">
                        {product.colorVariants.map(({ label, image }, index) => (
                          <button key={label} className={image ? "swatch" : "choice"} title={label}
                            aria-pressed={selectedColor === index}
                            onClick={() => {
                              setSelectedColor(index);
                              if (image) setSelectedImage(images.indexOf(image));
                            }}>
                            {image ? <img src={image} alt={label} /> : label}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}
                </div>
              )}
            </div>

            <div className="payment-summary">
              <div>
                <strong>{formatPrice(currentPrice * 0.95)} no Pix</strong>
                <p>ou 12x de {formatPrice(currentPrice / 12)} no cartão</p>
              </div>
              <div className="quantity" role="group" aria-label="Quantidade">
                <button disabled={quantity <= 1} aria-label="Diminuir quantidade" onClick={() => setQuantity(quantity - 1)}><Minus /></button>
                <output>{quantity}</output>
                <button disabled={quantity >= 10} aria-label="Aumentar quantidade" onClick={() => setQuantity(quantity + 1)}><Plus /></button>
              </div>
            </div>
            {buy}
            <div className="trust">
              <Link to="/prazo-de-entrega"><Truck />Frete grátis</Link>
              <Link to="/trocas-e-devolucoes"><RefreshCw />Devolução em 7 dias</Link>
              <span><ShieldCheck />Compra protegida</span>
            </div>
            <PaymentStrip />
            <p className="payment-caption">Disponibilidade dos meios de pagamento no checkout.</p>
          </section>
        </div>

        <div className="product-info" onErrorCapture={({ target }) => {
          if (target instanceof HTMLImageElement) (target.closest("a") ?? target).hidden = true;
        }}>
          {mainProduct && (
            <section className="description">
              <h2>Conheça cada detalhe</h2>
              <ProductDescription productId={product.id} />
            </section>
          )}
          {baseImages.slice(1).some((url) => !missingPhotos.includes(url)) && (
            <section className="details">
              <h2>O produto em detalhes</h2>
              <ProductDetails images={baseImages.filter((url, i) => !i || !missingPhotos.includes(url))} productName={product.name} />
            </section>
          )}
          <section className="repeat-offer">
            <h2>{product.name}</h2>
            {offer}
            {buy}
          </section>
          <ProductFAQ />
          {mainProduct && <div id="avaliacoes"><ProductReviews productId={product.id} /></div>}
        </div>
      </main>
      <Footer payments={<PaymentStrip />} />
      <ExitIntentPopup />
    </div>
  );
};

export default ProductPage;
