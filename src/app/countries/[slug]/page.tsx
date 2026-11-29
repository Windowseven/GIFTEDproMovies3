'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { TrailerModal } from '@/components/customer/TrailerModal';
import { LipaModal } from '@/components/customer/LipaModal';
import { SearchDrawer } from '@/components/customer/SearchDrawer';
import { catalogApi } from '@/lib/api/catalogApi';
import type { CustomerTitleCard, TaxonomyCountry } from '@/lib/api/types';
import { Globe, ChevronRight, Film, Tv, RefreshCw } from 'lucide-react';

interface CountryDetailsPageProps {
  params: Promise<{ slug: string }>;
}

export default function CountryDetailsPage({ params }: CountryDetailsPageProps) {
  const { slug } = use(params);
  const [country, setCountry] = useState<TaxonomyCountry | null>(null);
  const [titles, setTitles] = useState<CustomerTitleCard[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notFoundState, setNotFoundState] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    async function loadCountryAndTitles() {
      setIsLoading(true);
      setNotFoundState(false);
      try {
        const taxonomies = await catalogApi.getTaxonomies();
        const normalizedSlug = decodeURIComponent(slug).trim().toLowerCase();
        const matchedCountry = (taxonomies.countries || []).find(
          (c) =>
            c.code.toLowerCase() === normalizedSlug ||
            c.name.toLowerCase() === normalizedSlug ||
            c.name.toLowerCase().replace(/\s+/g, '-') === normalizedSlug,
        );

        if (!matchedCountry) {
          if (!cancelled) setNotFoundState(true);
          return;
        }

        const res = await catalogApi.listTitles({
          countryId: matchedCountry.id,
          limit: 60,
        });

        if (!cancelled) {
          setCountry(matchedCountry);
          setTitles(res.items || []);
        }
      } catch {
        if (!cancelled) setNotFoundState(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadCountryAndTitles();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans">
        <CustomerHeader />
        <main id="main-content" className="flex-1 flex flex-col items-center justify-center py-32 space-y-3">
          <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
          <p className="text-xs font-mono text-gray-400">Loading country catalog...</p>
        </main>
        <CustomerFooter />
      </div>
    );
  }

  if (notFoundState || !country) {
    return (
      <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans">
        <CustomerHeader />
        <main id="main-content" className="flex-1 flex flex-col items-center justify-center py-32 space-y-4 px-4 text-center">
          <Globe className="w-12 h-12 text-gray-600" />
          <h1 className="text-xl font-bold text-white">Country Not Found</h1>
          <p className="text-xs text-gray-400 max-w-sm">
            We could not find an active origin country matching &ldquo;{slug}&rdquo;.
          </p>
          <Link
            href="/countries"
            className="px-5 py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
          >
            View All Countries
          </Link>
        </main>
        <CustomerFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans selection:bg-[#E50914] selection:text-white">
      <CustomerHeader />

      <main id="main-content" className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-8">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-gray-400">
            <Link href="/" className="hover:text-white">Home</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link href="/countries" className="hover:text-white">Countries</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-white font-bold">{country.name}</span>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 text-xs font-mono font-bold uppercase">
            <span className="text-sm">{country.flagEmoji || '🌍'}</span>
            <span>Origin Spotlight • {country.code}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
            Titles from {country.name}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 max-w-2xl leading-relaxed">
            Published movies and series produced in {country.name}, translated into Swahili with certified DJ commentary editions.
          </p>
        </div>

        {titles.length === 0 ? (
          <div className="py-20 text-center space-y-3 bg-[#111318] rounded-3xl border border-[#262932]">
            <Film className="w-10 h-10 text-gray-600 mx-auto" />
            <h3 className="text-base font-bold text-white">No titles found for {country.name} yet</h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              Our Media Team is regularly translating and publishing new titles from {country.name}.
            </p>
            <Link
              href="/movies"
              className="inline-block px-4 py-2 rounded-full bg-[#E50914] text-white font-bold text-xs"
            >
              Browse All Movies
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
            {titles.map((item) => {
              const href = item.contentType === 'series' ? `/series/${item.slug}` : `/movies/${item.slug}`;
              return (
                <Link
                  key={item.id}
                  href={href}
                  className="group rounded-2xl bg-[#111318] border border-[#262932] hover:border-[#E50914]/60 overflow-hidden transition-all duration-300 flex flex-col shadow-lg"
                >
                  <div className="relative aspect-[2/3] bg-neutral-900 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.posterUrl || '/images/placeholders/movie_card_empty.svg'}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/80 backdrop-blur-md border border-white/15 text-[10px] font-mono uppercase text-white inline-flex items-center gap-1">
                      {item.contentType === 'series' ? <Tv className="w-3 h-3 text-[#D6A84F]" /> : <Film className="w-3 h-3 text-[#E50914]" />}
                      <span>{item.contentType}</span>
                    </span>
                  </div>
                  <div className="p-3.5 space-y-1 flex-1 flex flex-col justify-between">
                    <h3 className="text-sm font-bold text-white group-hover:text-[#E50914] transition-colors line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="text-[11px] font-mono text-gray-400">
                      {item.releaseYear} {item.categories?.[0]?.name ? `• ${item.categories[0].name}` : ''}
                    </p>
                  </div>
                </Link>
              );
            })}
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
