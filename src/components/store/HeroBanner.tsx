import { Link } from "react-router-dom";
import heroBanner from "@/assets/hero-banner-belacasa.png";

/**
 * Banner principal da home.
 * Atualizado com a nova imagem institucional BelaCasa.
 */
const HeroBanner = () => {
  return (
    <section className="w-full bg-background overflow-hidden border-b border-border">
      {/* Separa o azul da arte para ajustar os tons frios sem mudar o dourado. */}
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <filter id="home-banner-green" colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix in="SourceGraphic" type="matrix" result="green" values="
            -.48 0 .48 0 0
            -.64 0 .64 0 0
               0 0   0 0 0
               0 0   0 1 0" />
          <feColorMatrix in="SourceGraphic" type="matrix" result="warm" values="
            1.04   0    0 0 0
               0 1.01   0 0 0
             .14   0  .83 0 0
               0   0    0 1 0" />
          <feComposite in="warm" in2="green" operator="arithmetic" k2="1" k3="1" />
        </filter>
      </svg>
      <Link
        to="/#tudo-para-sua-casa"
        aria-label="Ver todos os produtos BelaCasa"
        className="block w-full hover:opacity-95 transition-opacity"
      >
        <img
          src={heroBanner}
          alt="Tudo para transformar seu lar - BelaCasa"
          className="home-banner-art w-full h-auto object-cover md:max-h-[600px] lg:max-h-[650px]"
          fetchPriority="high"
          decoding="async"
          width={1920}
          height={800}
        />
      </Link>
    </section>
  );
};

export default HeroBanner;
