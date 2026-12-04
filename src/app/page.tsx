'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { HeroBillboard } from '@/components/customer/HeroBillboard';
import { ContentRail } from '@/components/customer/ContentRail';
import { LazyCustomerModals } from '@/components/customer/LazyCustomerModals';
import { publicCatalogClient } from '@/lib/api/publicCatalogClient';
import { MovieItem, CategoryItem, CountryItem, DjItem } from '@/types/customer';
import { useCustomer } from '@/context/CustomerContext';
import { Play, AlertTriangle, RefreshCw } from 'lucide-react';
import Link from 'next/link';

const CuratedSpotlightDeck = dynamic(
  () => import('@/components/customer/CuratedSpotlightDeck').then((m) => m.CuratedSpotlightDeck),
);
const CategoryRail = dynamic(
  () => import('@/components/customer/CategoryRail').then((m) => m.CategoryRail),
);
const CountryRail = dynamic(
  () => import('@/components/customer/CountryRail').then((m) => m.CountryRail),
);
const DjSpotlightRail = dynamic(
  () => import('@/components/customer/DjSpotlightRail').then((m) => m.DjSpotlightRail),
);
const VipPassPromoBanner = dynamic(
  () => import('@/components/customer/VipPassPromoBanner').then((m) => m.VipPassPromoBanner),
);

export default function CustomerHomePage() {
  const { isAuthenticated, continueWatching } = useCustomer();

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [heroList, setHeroList] = useState<MovieItem[]>([]);
  const [releasesList, setReleasesList] = useState<MovieItem[]>([]);
  const [categoriesList, setCategoriesList] = useState<CategoryItem[]>([]);
  const [countriesList, setCountriesList] = useState<CountryItem[]>([]);
  const [djsList, setDjsList] = useState<DjItem[]>([]);

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoadError(null);
    if (forceRefresh) {
      setIsLoading(true);
    }
    try {
      if (forceRefresh) {
        publicCatalogClient.invalidate();
      }
      // Fetch 20 titles max for the homepage (10 New Releases + 10 Popular); full catalog lives at /movies
      const [movies, cats, countries, djs] = await Promise.all([
        publicCatalogClient.getMovies(20),
        publicCatalogClient.getCategories(),
        publicCatalogClient.getCountries(),
        publicCatalogClient.getDJs(),
      ]);

      setHeroList(movies.slice(0, 5));
      setReleasesList(movies);
      setCategoriesList(cats);
      setCountriesList(countries);
      setDjsList(djs);
    } catch (e) {
      console.error('Error synchronizing customer home data:', e);
      setLoadError('Unable to reach the catalog right now. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void loadData(false);
    }, 0);

    const handleUpdate = () => {
      void loadData(true);
    };
    window.addEventListener('giftedpro_data_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      clearTimeout(initTimer);
      window.removeEventListener('giftedpro_data_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [loadData]);

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans selection:bg-[#E50914] selection:text-white">
      {/* Global Customer Navigation */}
      <CustomerHeader />

      {/* Main Content Area */}
      <main id="main-content" className="flex-1 pb-16 space-y-4">
        {/* 1. Cinematic Hero Billboard Carousel */}
        <HeroBillboard movies={heroList} isLoading={isLoading} />

        {/* Visible Offline / API Error Recovery Banner */}
        {loadError && !isLoading && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div
              role="alert"
              aria-live="assertive"
              className="p-4 sm:p-5 rounded-2xl bg-rose-950/40 border border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-white">Catalog temporarily unavailable</p>
                  <p className="text-xs text-rose-200">{loadError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadData(true)}
                className="min-h-11 px-4 py-2 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white text-xs font-bold font-mono inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}

        {/* Continue Watching Rail (Shown when authenticated or has watch history) */}
        {isAuthenticated && continueWatching.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  Resume Playback
                </p>
                <h3 className="text-xl sm:text-2xl font-black text-white">Continue Watching</h3>
              </div>
              <Link
                href="/library"
                className="text-xs font-mono text-gray-400 hover:text-white"
              >
                View Library →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {continueWatching.map((item) => (
                <Link
                  key={item.id}
                  href={`/movies/${item.slug}`}
                  className="group relative rounded-2xl bg-[#111318] border border-[#262932] hover:border-[#E50914]/50 overflow-hidden flex gap-4 p-3 transition-all hover:scale-[1.01]"
                >
                  <div className="relative w-24 h-16 rounded-xl overflow-hidden bg-neutral-900 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.backdropUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center group-hover:bg-[#E50914]/40 transition-colors">
                      <Play className="w-5 h-5 text-white fill-current" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col justify-center">
                    <h4 className="text-xs font-bold text-white group-hover:text-[#E50914] transition-colors truncate">
                      {item.title}
                    </h4>
                    <p className="text-[11px] font-mono text-[#D6A84F] truncate mt-0.5">
                      {item.djName}
                    </p>
                    {/* Progress Bar */}
                    <div className="w-full h-1 bg-white/15 rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-[#E50914] rounded-full"
                        style={{ width: `${item.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Adaptive Catalog Discovery: Small Catalog vs Large Catalog */}
        {releasesList.length > 0 && releasesList.length <= 5 ? (
          /* Adaptive Mode A: Compact Editorial Showcase (Prevents triple-rail duplication) */
          <CuratedSpotlightDeck movies={releasesList} />
        ) : (
          /* Adaptive Mode B: Multi-Rail Showcase (When catalog has > 5 distinct titles) */
          <>
            <ContentRail
              title="New Releases"
              subtitle="Recently Uploaded &amp; Dubbed"
              movies={releasesList.slice(0, 10)}
              featuredBadge={true}
              seeAllHref="/movies"
            />
            {releasesList.length > 10 && (
              <ContentRail
                title="Popular Movies"
                subtitle="Most Watched &amp; Downloaded"
                movies={releasesList.slice(10, 20)}
                seeAllHref="/movies"
              />
            )}
          </>
        )}

        {/* 4. Required Order: Movies by Categories */}
        <CategoryRail categories={categoriesList} isLoading={isLoading} />

        {/* 5. Required Order: Movies by Country */}
        <CountryRail countries={countriesList} isLoading={isLoading} />

        {/* 6. Required Order: DJs / Translators Collection */}
        <DjSpotlightRail djs={djsList} isLoading={isLoading} />

        {/* VIP Pass Callout Banner */}
        <VipPassPromoBanner />
      </main>

      {/* Global Interactive Modals (Lazy-Loaded On Demand) */}
      <LazyCustomerModals />

      {/* Global Customer Footer */}
      <CustomerFooter />
    </div>
  );
}
