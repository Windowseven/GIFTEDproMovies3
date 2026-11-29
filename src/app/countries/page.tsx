'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { TrailerModal } from '@/components/customer/TrailerModal';
import { LipaModal } from '@/components/customer/LipaModal';
import { SearchDrawer } from '@/components/customer/SearchDrawer';
import { catalogApi } from '@/lib/api/catalogApi';
import type { TaxonomyCountry } from '@/lib/api/types';
import { Globe, ArrowRight, RefreshCw } from 'lucide-react';

export default function CountriesHubPage() {
  const [countries, setCountries] = useState<TaxonomyCountry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadCountries() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await catalogApi.getTaxonomies();
        if (!cancelled) {
          setCountries(res.countries || []);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load origin countries.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadCountries();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans selection:bg-[#E50914] selection:text-white">
      <CustomerHeader />

      <main id="main-content" className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 text-xs font-mono font-bold uppercase">
            <Globe className="w-3.5 h-3.5" />
            <span>Geographic Discovery</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
            Titles by Origin Country
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 max-w-2xl leading-relaxed">
            Explore published movies and series by production territory — from Tanzanian cinema and Nollywood to Hollywood and Bollywood releases translated into Swahili.
          </p>
        </div>

        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-gray-400">
            <RefreshCw className="w-7 h-7 text-blue-400 animate-spin" />
            <p className="text-xs font-mono">Loading origin countries...</p>
          </div>
        ) : error ? (
          <div className="p-6 rounded-2xl bg-red-950/30 border border-red-500/40 text-xs text-red-300">
            {error}
          </div>
        ) : countries.length === 0 ? (
          <div className="py-20 text-center space-y-3 bg-[#111318] rounded-3xl border border-[#262932]">
            <Globe className="w-10 h-10 text-gray-600 mx-auto" />
            <h2 className="text-base font-bold text-white">No countries configured yet</h2>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              Browse the full published movie and series catalog while territories are being populated.
            </p>
            <Link
              href="/movies"
              className="inline-block px-5 py-2.5 rounded-full bg-[#E50914] text-white font-bold text-xs"
            >
              Browse Movies
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {countries.map((country) => (
              <Link
                key={country.id}
                href={`/countries/${encodeURIComponent(country.code.toLowerCase())}`}
                className="group p-5 rounded-3xl bg-[#111318] border border-[#262932] hover:border-blue-500/60 transition-all duration-300 transform hover:scale-[1.02] flex items-center justify-between shadow-lg"
              >
                <div className="flex items-center gap-4">
                  <span className="text-3xl group-hover:scale-125 transition-transform">
                    {country.flagEmoji || '🌍'}
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-white group-hover:text-blue-400 transition-colors">
                      {country.name}
                    </h3>
                    <p className="text-xs font-mono text-gray-400 uppercase">
                      {country.code}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-600 group-hover:text-blue-400 group-hover:translate-x-1 transition-all" />
              </Link>
            ))}
          </div>
        )}
      </main>

      <TrailerModal />
      <LipaModal />
      <SearchDrawer />
      <CustomerFooter />
    </div>
  );
}
