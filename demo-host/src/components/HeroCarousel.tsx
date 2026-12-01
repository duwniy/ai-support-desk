import { useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { HERO_SLIDES } from '../data/products';

interface HeroCarouselProps {
  onShopClick: () => void;
}

export function HeroCarousel({ onShopClick }: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const slide = HERO_SLIDES[activeIndex];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  return (
    <section className="relative overflow-hidden rounded-3xl px-6 py-8 sm:px-14 sm:py-12" style={{
      background: 'linear-gradient(135deg, #F3F0FF 0%, #EAE3FF 55%, #DDD2FE 100%)',
    }}>
      {/* Subtle translucent circular highlights */}
      <div className="pointer-events-none absolute -right-12 -top-16 h-72 w-72 rounded-full bg-white/35 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-[#6347F5]/10 blur-3xl" />

      <div className="relative z-10 grid items-center gap-8 md:grid-cols-2">
        {/* Left column */}
        <div className="flex flex-col items-start">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl">
            <span className="block">{slide.headingLine1}</span>
            <span className="block text-[#6347F5]">{slide.headingLine2}</span>
          </h1>
          <p className="mt-4 max-w-md text-sm font-medium text-slate-600 sm:text-base">
            {slide.subtitle}
          </p>
          <button
            type="button"
            onClick={onShopClick}
            className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#6347F5] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-[#6347F5]/25 transition hover:bg-[#5236E0]"
          >
            <span>{slide.ctaLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          {/* Bottom-left carousel dots */}
          <div className="mt-8 flex items-center gap-2">
            {HERO_SLIDES.map((s, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Слайд ${idx + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    isActive ? 'w-7 bg-[#6347F5]' : 'w-2 bg-slate-400/50 hover:bg-slate-400'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Right column visual */}
        <div className="flex items-center justify-center">
          <img
            src={slide.image}
            alt={`${slide.headingLine1} ${slide.headingLine2}`}
            className="h-52 w-full max-w-sm object-contain drop-shadow-sm sm:h-64"
          />
        </div>
      </div>

      {/* Left & right circular white arrows */}
      <button
        type="button"
        onClick={handlePrev}
        aria-label="Предыдущий слайд"
        className="absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-700 shadow-md transition hover:scale-105 hover:text-[#6347F5]"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={handleNext}
        aria-label="Следующий слайд"
        className="absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-700 shadow-md transition hover:scale-105 hover:text-[#6347F5]"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </section>
  );
}
