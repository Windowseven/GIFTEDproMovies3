'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { MovieItem } from '@/types/customer';
import { useCustomer } from '@/context/CustomerContext';
import {
  Play,
  Pause,
  Film,
  Info,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  Mic,
} from 'lucide-react';

interface HeroBillboardProps {
  movies: MovieItem[];
  isLoading?: boolean;
}

export function HeroBillboard({ movies, isLoading = false }: HeroBillboardProps) {
  const { openTrailer } = useCustomer();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHoveredOrFocused, setIsHoveredOrFocused] = useState(false);
  const [isManuallyPaused, setIsManuallyPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [progressKey, setProgressKey] = useState(0);

  // Touch swipe refs
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const totalSlides = movies.length;
  const isPaused = isHoveredOrFocused || isManuallyPaused || prefersReducedMotion;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const nextSlide = useCallback(() => {
    if (totalSlides === 0) return;
    setCurrentIndex((prev) => (prev + 1) % totalSlides);
    setProgressKey((prev) => prev + 1);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    if (totalSlides === 0) return;
    setCurrentIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
    setProgressKey((prev) => prev + 1);
  }, [totalSlides]);

  const goToSlide = (index: number) => {
    setCurrentIndex(index);
    setProgressKey((prev) => prev + 1);
  };

  // Auto-advance billboard every 6.5s unless hovered or interacted with
  useEffect(() => {
    if (isPaused || totalSlides <= 1) return;

    const timer = setTimeout(() => {
      nextSlide();
    }, 6500);

    return () => clearTimeout(timer);
  }, [currentIndex, isPaused, totalSlides, nextSlide, progressKey]);

  // Touch handlers for mobile swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    setIsHoveredOrFocused(true);
    touchStartX.current = e.targetTouches[0].clientX;
    touchEndX.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    setIsHoveredOrFocused(false);
    if (!touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    if (distance > 50) {
      // Swiped left -> next slide
      nextSlide();
    } else if (distance < -50) {
      // Swiped right -> prev slide
      prevSlide();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  if (!movies || movies.length === 0) {
    return (
      <div
        aria-label={isLoading ? 'Loading featured movies' : 'Featured cinema showcase'}
        className="relative w-full h-[68vh] min-h-[520px] max-h-[720px] overflow-hidden bg-gradient-to-b from-[#13161E] via-[#0C0E13] to-[#08090C] flex flex-col justify-end"
      >
        <div
          className={`max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 space-y-4 ${
            isLoading ? 'animate-pulse' : ''
          }`}
        >
          {isLoading ? (
            <>
              <div className="h-6 w-44 rounded-full bg-white/10" />
              <div className="h-14 w-96 max-w-full rounded-xl bg-white/10" />
              <div className="h-4 w-64 rounded bg-white/10" />
              <div className="h-12 w-48 rounded-full bg-[#E50914]/30" />
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E50914]/20 border border-[#E50914]/40 text-[#E50914] text-[11px] font-mono font-bold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                <span>GIFTEDproMovies Cinema</span>
              </span>
              <h1 className="text-4xl sm:text-6xl font-bebas text-white tracking-wide leading-none">
                Swahili-Translated Cinema &amp; Series
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 max-w-xl">
                Explore blockbuster movies and series with certified DJ voice commentary and offline mobile MP4 downloads.
              </p>
              <div className="pt-2">
                <Link
                  href="/movies"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs sm:text-sm shadow-xl shadow-[#E50914]/35 transition-all"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Explore Catalog</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured movies showcase"
      className="relative w-full h-[68vh] min-h-[520px] max-h-[720px] overflow-hidden bg-[#08090C] select-none group/billboard"
      onMouseEnter={() => setIsHoveredOrFocused(true)}
      onMouseLeave={() => setIsHoveredOrFocused(false)}
      onFocus={() => setIsHoveredOrFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsHoveredOrFocused(false);
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Horizontal Continuous Sliding Track */}
      <div
        className="flex h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ transform: `translateX(-${currentIndex * 100}%)` }}
      >
        {movies.map((movie, index) => {
          const isActive = currentIndex === index;
          const isNearby =
            index === 0 ||
            Math.abs(index - currentIndex) <= 1 ||
            (currentIndex === 0 && index === totalSlides - 1) ||
            (currentIndex === totalSlides - 1 && index === 0);
          const primaryDj = movie.availableDjs?.[0] || 'Swahili Dub';
          const isHeroLcp = index === 0;

          return (
            <div
              key={movie.id}
              className="w-full shrink-0 h-full relative overflow-hidden flex flex-col justify-end"
            >
              {/* Slide Backdrop Image: mount only active/adjacent slides to conserve RAM & GPU textures */}
              {isNearby ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={movie.backdropUrl || movie.posterUrl}
                  alt={movie.title}
                  fetchPriority={isHeroLcp ? 'high' : 'low'}
                  loading={isHeroLcp ? 'eager' : 'lazy'}
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div className="absolute inset-0 bg-[#0E1015]" aria-hidden="true" />
              )}

              {/* Multi-Directional Scrim Gradients */}
              <div className="absolute inset-0 scrim-hero z-10 pointer-events-none" />
              <div className="absolute inset-0 scrim-bottom z-10 pointer-events-none" />

              {/* Slide Content Box */}
              <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
                <div
                  className={`max-w-2xl space-y-4 transition-all duration-700 ${
                    isActive
                      ? 'opacity-100 translate-y-0'
                      : 'opacity-0 translate-y-6 pointer-events-none'
                  }`}
                >
                  {/* Badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E50914] text-white text-[11px] font-mono font-black tracking-wider uppercase shadow-md shadow-[#E50914]/30">
                      <Sparkles className="w-3 h-3" />
                      <span>Trending Spotlight</span>
                    </span>

                    {movie.availableDjs && movie.availableDjs.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D6A84F]/20 border border-[#D6A84F]/40 text-[#D6A84F] text-[11px] font-mono font-bold uppercase">
                        <Mic className="w-3 h-3" />
                        <span>{primaryDj} Dub Edition</span>
                      </span>
                    )}

                    <span className="px-2.5 py-1 rounded bg-[#0B0C10]/85 border border-white/15 text-xs font-mono text-gray-200">
                      {movie.ageRating || '18+'}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-[#0B0C10]/85 border border-white/15 text-xs font-mono text-emerald-400 font-bold">
                      Swahili Dub
                    </span>
                  </div>

                  {/* Title in Cinematic Bebas Neue */}
                  <h1 className="text-4xl sm:text-6xl lg:text-7xl font-bebas text-white tracking-wide leading-none drop-shadow-2xl">
                    {movie.title}
                  </h1>

                  {/* Metadata line */}
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs sm:text-sm font-mono text-gray-200">
                    <span>{movie.releaseYear}</span>
                    {movie.durationMinutes > 0 && (
                      <>
                        <span aria-hidden="true">•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#B8BCC6]" aria-hidden="true" />
                          <span>{movie.durationMinutes} min</span>
                        </span>
                      </>
                    )}
                    {movie.genres.length > 0 && (
                      <>
                        <span aria-hidden="true">•</span>
                        <span className="text-[#D1D5DB]">{movie.genres.join(', ')}</span>
                      </>
                    )}
                  </div>

                  {/* Synopsis */}
                  <p className="text-xs sm:text-sm text-gray-300 line-clamp-3 leading-relaxed max-w-xl drop-shadow-md">
                    {movie.description}
                  </p>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href={movie.id.startsWith('s-') ? `/series/${movie.slug}` : `/movies/${movie.slug}`}
                      className="px-6 py-3.5 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-xl shadow-[#E50914]/35 transition-all transform hover:scale-105 active:scale-95"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>View Movie &amp; Dubs</span>
                    </Link>

                    {movie.trailerUrl && (
                      <button
                        onClick={() => openTrailer(movie.title, movie.trailerUrl || undefined, movie.slug)}
                        className="px-5 py-3.5 rounded-full bg-[#181A21]/90 hover:bg-[#262932] text-white font-semibold text-xs sm:text-sm flex items-center gap-2 border border-white/20 transition-colors active:scale-95 cursor-pointer"
                      >
                        <Film className="w-4 h-4" />
                        <span>Preview Trailer</span>
                      </button>
                    )}

                    <Link
                      href="/movies"
                      className="px-4 py-3.5 rounded-full bg-[#111318]/80 hover:bg-[#181A21] text-gray-300 hover:text-white text-xs sm:text-sm flex items-center gap-1.5 border border-[#262932] transition-colors"
                    >
                      <Info className="w-4 h-4" />
                      <span>Browse All</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Slide Navigation Controls (WCAG 2.1 Auto-Rotating Controls: Pause/Play + Prev/Next) */}
      <div className="absolute bottom-6 right-6 z-30 flex items-center gap-2.5">
        {totalSlides > 1 && (
          <button
            type="button"
            onClick={() => setIsManuallyPaused((prev) => !prev)}
            aria-pressed={isManuallyPaused}
            aria-label={isManuallyPaused ? 'Resume featured carousel' : 'Pause featured carousel'}
            className="w-11 h-11 rounded-full bg-[#0B0C10]/85 hover:bg-[#181A21] border border-white/25 text-white flex items-center justify-center transition-colors active:scale-90 shadow-xl cursor-pointer"
          >
            {isManuallyPaused ? (
              <Play className="w-4 h-4 fill-current translate-x-0.5" aria-hidden="true" />
            ) : (
              <Pause className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}

        {/* Previous button */}
        <button
          type="button"
          onClick={prevSlide}
          className="w-11 h-11 rounded-full bg-[#0B0C10]/85 hover:bg-[#E50914] border border-white/25 text-white flex items-center justify-center transition-colors active:scale-90 shadow-xl cursor-pointer"
          aria-label="Previous featured movie"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Live Progress Bar Capsules */}
        <div className="hidden sm:flex items-center gap-2 px-1">
          {movies.map((_, idx) => {
            const isSelected = currentIndex === idx;

            if (isSelected) {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  className="w-12 sm:w-16 h-2 rounded-full bg-white/25 overflow-hidden relative cursor-pointer transition-all"
                  aria-label={`Slide ${idx + 1} of ${totalSlides} (current)`}
                  aria-current="true"
                >
                  <div
                    key={`progress-${progressKey}-${idx}`}
                    className={`h-full bg-[#E50914] rounded-full animate-slide-progress ${
                      isPaused ? 'paused' : ''
                    }`}
                  />
                </button>
              );
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => goToSlide(idx)}
                className="w-2.5 h-2 rounded-full bg-white/35 hover:bg-white/85 transition-all cursor-pointer"
                aria-label={`Go to slide ${idx + 1} of ${totalSlides}`}
              />
            );
          })}
        </div>

        {/* Next button */}
        <button
          type="button"
          onClick={nextSlide}
          className="w-11 h-11 rounded-full bg-[#0B0C10]/85 hover:bg-[#E50914] border border-white/25 text-white flex items-center justify-center transition-colors active:scale-90 shadow-xl cursor-pointer"
          aria-label="Next featured movie"
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
