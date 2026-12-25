import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

interface GalleryProps {
  name: string;
  images: string[];
  index: number;
  onChange: (index: number) => void;
  onMissing: (src: string) => void;
}

export default function ProductGallery({ name, images, index, onChange, onMissing }: GalleryProps) {
  const zoom = useRef<HTMLDialogElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const multiple = images.length > 1;
  const move = (step: number) => onChange((index + step + images.length) % images.length);

  useEffect(() => {
    const rail = thumbs.current;
    const active = rail?.children[index] as HTMLElement | undefined;
    if (!rail || !active) return;
    rail.scrollLeft = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
  }, [index]);

  const arrows = multiple && (
    <>
      <button className="gallery-arrow prev" aria-label="Foto anterior" onClick={() => move(-1)}><ChevronLeft /></button>
      <button className="gallery-arrow next" aria-label="Próxima foto" onClick={() => move(1)}><ChevronRight /></button>
    </>
  );

  return (
    <section className="product-gallery" aria-label="Fotos do produto"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}>
      <div className="hero-frame"
        onTouchStart={({ touches }) => {
          start.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
        }}
        onTouchEnd={({ changedTouches }) => {
          if (!start.current) return;
          const dx = changedTouches[0].clientX - start.current.x;
          const dy = changedTouches[0].clientY - start.current.y;
          if (Math.abs(dx) > Math.max(35, Math.abs(dy))) move(dx > 0 ? -1 : 1);
          start.current = null;
        }}>
        <button className="hero-open" aria-label="Ampliar foto" onClick={() => zoom.current?.showModal()}>
          <img key={images[index]} src={images[index]} onError={() => onMissing(images[index])} alt={name} fetchPriority="high" />
        </button>
        {arrows}
        {multiple && <div className="gallery-dots">
          {images.map((_, i) => (
            <button key={i} aria-label={`Ir para foto ${i + 1}`} aria-pressed={index === i} onClick={() => onChange(i)} />
          ))}
        </div>}
      </div>
      <span className="sr-only" aria-live="polite">{index + 1} de {images.length}</span>
      {multiple && <div className="thumbs" ref={thumbs}>
        {images.map((src, i) => (
          <button key={src} aria-label={`Ver foto ${i + 1}`} aria-pressed={index === i} onClick={() => onChange(i)}>
            <img src={src} onError={() => onMissing(src)} alt="" />
          </button>
        ))}
      </div>}
      <dialog className="photo-zoom" ref={zoom} aria-label="Foto ampliada"
        onClick={(event) => { if (event.target === zoom.current) zoom.current.close(); }}>
        <button className="gallery-arrow close" aria-label="Fechar foto" onClick={() => zoom.current?.close()}><X /></button>
        <img src={images[index]} alt={name} />
        {arrows}
      </dialog>
    </section>
  );
}
