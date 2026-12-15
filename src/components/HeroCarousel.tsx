"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Tag } from "lucide-react";

export interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  ctaLabel: string;
  ctaHref: string;
}

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);

  const count = slides.length;

  const next = useCallback(() => {
    setIndex((i) => (i + 1) % count);
  }, [count]);

  const prev = useCallback(() => {
    setIndex((i) => (i - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (count <= 1 || paused || hoverPaused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = setInterval(next, 5500);
    return () => clearInterval(timer);
  }, [count, paused, hoverPaused, next]);

  if (count === 0) return null;

  const active = slides[index] ?? slides[0];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Promotional highlights"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocus={() => setHoverPaused(true)}
      onBlur={() => setHoverPaused(false)}
      className="relative overflow-hidden border-b-4 border-yellow-400 bg-blue-950 text-white"
    >
      {/* Slide Background Image */}
      <div className="relative min-h-[380px] sm:min-h-[430px] lg:min-h-[460px]">
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            aria-hidden={idx !== index}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              idx === index ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            {slide.imageUrl ? (
              <img
                src={slide.imageUrl}
                alt={slide.title}
                fetchPriority={idx === 0 ? "high" : "low"}
                className="h-full w-full object-cover object-center"
              />
            ) : (
              <div className="h-full w-full bg-blue-950" />
            )}
            {/* High-contrast directional scrim in brand Blue/Emerald */}
            <div className="absolute inset-0 bg-gradient-to-r from-blue-950/95 via-blue-950/80 to-emerald-950/35" />
          </div>
        ))}

        {/* Slide Foreground Content */}
        <div className="relative z-10 mx-auto flex min-h-[380px] max-w-7xl flex-col justify-center px-4 py-12 sm:min-h-[430px] sm:px-6 lg:min-h-[460px]">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-900/90 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-yellow-300 shadow-sm">
              <Tag className="h-3.5 w-3.5" />
              {active.badgeText || "PROMOTIONAL OFFER"}
            </span>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-5xl">
              {active.title}
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-blue-50/95 sm:text-lg">
              {active.subtitle}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={active.ctaHref || "/shop"}
                className="inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-yellow-300"
              >
                <span>{active.ctaLabel || "Shop Now"}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/specials"
                className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-emerald-800/90 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-emerald-700"
              >
                <span>View All Specials</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Carousel Controls */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous promotional banner"
              className="absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-blue-950/75 p-2.5 text-white backdrop-blur-sm transition hover:bg-emerald-800 sm:inline-flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next promotional banner"
              className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-blue-950/75 p-2.5 text-white backdrop-blur-sm transition hover:bg-emerald-800 sm:inline-flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/20 bg-blue-950/80 px-4 py-2 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Resume banner auto-scroll" : "Pause banner auto-scroll"}
                className="text-blue-100 hover:text-yellow-300"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
              <div className="flex items-center gap-2" role="tablist" aria-label="Choose promotional slide">
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={i === index}
                    aria-label={`Slide ${i + 1}: ${s.title}`}
                    onClick={() => setIndex(i)}
                    className={`h-2.5 rounded-full transition-all ${
                      i === index ? "w-7 bg-yellow-400" : "w-2.5 bg-white/45 hover:bg-white/80"
                    }`}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
