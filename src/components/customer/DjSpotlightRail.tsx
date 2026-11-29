'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { DjItem } from '@/types/customer';
import { Mic, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';

interface DjSpotlightRailProps {
  djs: DjItem[];
  isLoading?: boolean;
}

export function DjSpotlightRail({ djs, isLoading = false }: DjSpotlightRailProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  if (!isLoading && djs.length === 0) return null;

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const offset = direction === 'left' ? -400 : 400;
      scrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  return (
    <section className="relative py-6 sm:py-8 space-y-4">
      {/* Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6A84F] font-bold flex items-center gap-1.5">
            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Master Commentators &amp; Translators</span>
          </p>
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight">
            DJ &amp; Audio Editions
          </h2>
        </div>

        <Link
          href="/djs"
          className="group inline-flex items-center gap-1 text-xs font-mono text-[#B8BCC6] hover:text-white transition-colors"
        >
          <span>All Commentators</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </Link>
      </div>

      {/* Rail */}
      <div className="relative group/dj">
        {!isLoading && djs.length > 2 && (
          <>
            <button
              type="button"
              onClick={() => scroll('left')}
              className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/80 hover:bg-[#D6A84F] hover:text-black border border-white/20 text-white items-center justify-center backdrop-blur-md shadow-xl transition-all cursor-pointer"
              aria-label="Scroll DJs left"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/80 hover:bg-[#D6A84F] hover:text-black border border-white/20 text-white items-center justify-center backdrop-blur-md shadow-xl transition-all cursor-pointer"
              aria-label="Scroll DJs right"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}

        <div
          ref={scrollRef}
          className="flex items-center gap-4 overflow-x-auto hide-scrollbar px-4 sm:px-6 lg:px-8 py-2 scroll-smooth"
        >
          {isLoading
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="shrink-0 w-64 sm:w-72 p-4 rounded-2xl bg-[#111318] border border-[#262932] animate-pulse space-y-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 shrink-0" />
                    <div className="space-y-2 flex-1">
                      <div className="h-3.5 w-28 rounded bg-white/10" />
                      <div className="h-3 w-20 rounded bg-white/5" />
                    </div>
                  </div>
                  <div className="h-8 rounded bg-white/5" />
                </div>
              ))
            : djs.map((dj) => (
                <Link
                  key={dj.id}
                  href={`/djs/${dj.slug}`}
                  className="group/card shrink-0 w-64 sm:w-72 p-4 rounded-2xl bg-[#111318] border border-[#262932] hover:border-[#D6A84F]/60 transition-all duration-300 transform hover:scale-[1.02] flex flex-col justify-between space-y-4 shadow-lg hover:shadow-[#D6A84F]/5"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="relative w-14 h-14 rounded-2xl overflow-hidden bg-[#181A21] border border-white/10 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={dj.avatarUrl}
                        alt={dj.stageName || dj.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover/card:scale-110 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-bold text-white group-hover/card:text-[#D6A84F] transition-colors truncate">
                          {dj.stageName || dj.name}
                        </h3>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-mono text-[#B8BCC6] block truncate">
                        {dj.tier || 'Approved Voice Artist'}
                      </span>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#181A21] text-xs font-mono text-[#D6A84F] border border-[#D6A84F]/20">
                        {dj.activeTitlesCount && dj.activeTitlesCount > 0 ? `${dj.activeTitlesCount} Releases` : 'Voice Artist'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#B8BCC6] line-clamp-2 leading-relaxed">
                    {dj.bio}
                  </p>

                  <div className="pt-2 border-t border-[#262932] flex items-center justify-between text-xs font-mono text-[#B8BCC6] group-hover/card:text-white transition-colors">
                    <span>Browse DJ Catalog</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D6A84F] group-hover/card:translate-x-1 transition-transform" aria-hidden="true" />
                  </div>
                </Link>
              ))}
        </div>
      </div>
    </section>
  );
}
