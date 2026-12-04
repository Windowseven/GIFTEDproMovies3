'use client';

import React from 'react';
import Link from 'next/link';
import { Crown, CheckCircle2, ArrowRight } from 'lucide-react';

export function VipPassPromoBanner() {
  return (
    <section className="rail-cv max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8" aria-labelledby="vip-pass-heading">
      <div className="relative rounded-3xl bg-gradient-to-r from-[#18150D] via-[#111318] to-[#181112] border border-[#D6A84F]/40 p-6 sm:p-10 overflow-hidden shadow-2xl">
        {/* Lightweight radial gradient ambient glow (zero GPU blur passes) */}
        <div
          className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top_right,rgba(214,168,79,0.14),transparent_52%),radial-gradient(circle_at_bottom_left,rgba(229,9,20,0.12),transparent_48%)]"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D6A84F]/15 border border-[#D6A84F]/30 text-[#D6A84F] text-xs font-mono font-bold uppercase">
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>GIFTEDproMovies VIP Catalog Pass</span>
            </div>

            <h2
              id="vip-pass-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight"
            >
              Unlock Swahili-Translated Movies, Series &amp; Fast Offline Downloads
            </h2>

            <p className="text-xs sm:text-sm text-[#D1D5DB] leading-relaxed">
              Get access to our curated catalog of movies and series with certified DJ commentary editions, high-speed offline mobile MP4 downloads, and zero advertisements. Sign in to view live TZS pass options.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-gray-200 pt-1">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Zero Ads</span>
              </span>
              <span className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Instant LIPA Mobile Money</span>
              </span>
              <span className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Offline Mobile MP4 Downloads</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full lg:w-auto">
            <Link
              href="/subscriptions"
              className="w-full sm:w-auto min-h-12 px-6 py-3.5 rounded-full bg-gradient-to-r from-[#D6A84F] to-[#F59E0B] text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xl shadow-[#D6A84F]/25 hover:opacity-90 transition-opacity active:scale-95"
            >
              <Crown className="w-4 h-4" aria-hidden="true" />
              <span>EXPLORE VIP PASSES</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
