'use client';

import React from 'react';
import Link from 'next/link';
import { CountryItem } from '@/types/customer';
import { Globe, ArrowRight } from 'lucide-react';

interface CountryRailProps {
  countries: CountryItem[];
  isLoading?: boolean;
}

export function CountryRail({ countries, isLoading = false }: CountryRailProps) {
  if (!isLoading && countries.length === 0) return null;

  return (
    <section className="rail-cv relative py-6 sm:py-8 space-y-4">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-blue-400 font-bold flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Global Origins</span>
          </p>
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight">
            Movies by Country
          </h2>
        </div>

        <Link
          href="/countries"
          className="group inline-flex items-center gap-1 text-xs font-mono text-[#B8BCC6] hover:text-white transition-colors"
        >
          <span>All Countries</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </Link>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 sm:gap-4">
          {isLoading
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="h-16 p-3.5 rounded-2xl bg-[#111318] border border-[#262932] animate-pulse flex items-center gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-white/10 shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3 w-16 rounded bg-white/10" />
                    <div className="h-2.5 w-12 rounded bg-white/5" />
                  </div>
                </div>
              ))
            : countries.map((country) => (
                <Link
                  key={country.code}
                  href={`/countries/${country.code.toLowerCase()}`}
                  className="group min-h-14 p-3.5 rounded-2xl bg-[#111318] border border-[#262932] hover:border-blue-500/50 transition-all duration-300 transform hover:scale-[1.02] flex items-center gap-3 shadow-sm"
                >
                  <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform" aria-hidden="true">
                    {country.flagEmoji}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-white group-hover:text-blue-400 transition-colors truncate">
                      {country.name}
                    </h3>
                    <p className="text-xs font-mono text-[#B8BCC6] truncate">
                      {country.contentCount && country.contentCount > 0 ? `${country.contentCount} movies` : 'Cinema'}
                    </p>
                  </div>
                </Link>
              ))}
        </div>
      </div>
    </section>
  );
}
