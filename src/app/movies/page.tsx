'use client';

import React, { useState, useMemo } from 'react';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { MovieCard } from '@/components/customer/MovieCard';
import { LazyCustomerModals } from '@/components/customer/LazyCustomerModals';
import { publicCatalogClient } from '@/lib/api/publicCatalogClient';
import { MovieItem, CategoryItem, DjItem } from '@/types/customer';
import { Film, SlidersHorizontal, AlertTriangle, RefreshCw } from 'lucide-react';
import { useEffect, useCallback } from 'react';

export default function MoviesCatalogPage() {
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedDj, setSelectedDj] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'trending' | 'rating' | 'price'>('newest');

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [moviesList, setMoviesList] = useState<MovieItem[]>([]);
  const [categoriesList, setCategoriesList] = useState<CategoryItem[]>([]);
  const [djsList, setDjsList] = useState<DjItem[]>([]);

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoadError(null);
    if (forceRefresh) setIsLoading(true);
    try {
      if (forceRefresh) publicCatalogClient.invalidate();
      const [movs, cats, djs] = await Promise.all([
        publicCatalogClient.getMovies(40),
        publicCatalogClient.getCategories(),
        publicCatalogClient.getDJs(),
      ]);
      setMoviesList(movs);
      setCategoriesList(cats);
      setDjsList(djs);
    } catch (e) {
      console.error('Error synchronizing movies catalog:', e);
      setLoadError('Unable to load the movies catalog right now. Please check your connection and try again.');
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

  const filteredMovies = useMemo(() => {
    let list = [...moviesList];

    if (selectedGenre !== 'All') {
      list = list.filter((m) => m.genres.includes(selectedGenre));
    }

    if (selectedDj !== 'All') {
      list = list.filter((m) => m.availableDjs && m.availableDjs.includes(selectedDj));
    }

    if (sortBy === 'newest') {
      list.sort((a, b) => {
        const timeA = new Date(a.publishedAt).getTime();
        const timeB = new Date(b.publishedAt).getTime();
        if (isNaN(timeA)) return 1;
        if (isNaN(timeB)) return -1;
        return timeB - timeA;
      });
    } else if (sortBy === 'trending') {
      list.sort((a, b) => (b.isTrending ? 1 : 0) - (a.isTrending ? 1 : 0));
    } else if (sortBy === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'price') {
      list.sort((a, b) => (a.streamPriceTsh || 1500) - (b.streamPriceTsh || 1500));
    }

    return list;
  }, [moviesList, selectedGenre, selectedDj, sortBy]);

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans selection:bg-[#E50914] selection:text-white">
      <CustomerHeader />

      <main id="main-content" className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-8">
        {/* Catalog Banner Header */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E50914]/15 border border-[#E50914]/30 text-[#E50914] text-xs font-mono font-bold uppercase">
            <Film className="w-3.5 h-3.5" />
            <span>Master Catalog</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
            Movies &amp; Blockbusters
          </h1>
          <p className="text-xs sm:text-sm text-[#B8BCC6] max-w-2xl leading-relaxed">
            Discover curated international and African cinema translated into Swahili with certified commentary by East Africa&apos;s leading voice artists.
          </p>
        </div>

        {/* Filter & Sort Bar */}
        <div className="p-4 rounded-3xl bg-[#111318] border border-[#262932] space-y-4 shadow-xl">
          {/* Genre Chips */}
          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-1">
            <span className="text-xs font-mono text-[#A6A8B0] uppercase tracking-wider shrink-0 mr-1">
              Genre:
            </span>
            <button
              type="button"
              aria-pressed={selectedGenre === 'All'}
              onClick={() => setSelectedGenre('All')}
              className={`min-h-10 px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                selectedGenre === 'All'
                  ? 'bg-[#E50914] text-white shadow-md shadow-[#E50914]/25'
                  : 'bg-[#181A21] text-[#B8BCC6] hover:text-white border border-[#262932]'
              }`}
            >
              All Genres
            </button>
            {categoriesList.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={selectedGenre === cat.name}
                onClick={() => setSelectedGenre(cat.name)}
                className={`min-h-10 px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                  selectedGenre === cat.name
                    ? 'bg-[#E50914] text-white shadow-md shadow-[#E50914]/25'
                    : 'bg-[#181A21] text-[#B8BCC6] hover:text-white border border-[#262932]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Secondary Filter: DJ selector + Sort dropdown */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#262932]/70 text-xs">
            <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
              <span className="text-xs font-mono text-[#A6A8B0] uppercase shrink-0">
                DJ Dub:
              </span>
              <button
                type="button"
                aria-pressed={selectedDj === 'All'}
                onClick={() => setSelectedDj('All')}
                className={`min-h-9 px-3 py-1 rounded-lg font-mono text-xs transition-colors cursor-pointer ${
                  selectedDj === 'All'
                    ? 'bg-white text-black font-bold'
                    : 'bg-[#181A21] text-[#B8BCC6] hover:text-white border border-[#262932]'
                }`}
              >
                All DJs
              </button>
              {djsList.map((dj) => (
                <button
                  key={dj.id}
                  type="button"
                  aria-pressed={selectedDj === dj.name}
                  onClick={() => setSelectedDj(dj.name)}
                  className={`min-h-9 px-3 py-1 rounded-lg font-mono text-xs shrink-0 transition-colors cursor-pointer ${
                    selectedDj === dj.name
                      ? 'bg-[#D6A84F] text-black font-bold'
                      : 'bg-[#181A21] text-[#B8BCC6] hover:text-white border border-[#262932]'
                  }`}
                >
                  {dj.name}
                </button>
              ))}
            </div>

            {/* Sort options */}
            <div className="flex items-center gap-2 shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#A6A8B0]" aria-hidden="true" />
              <label htmlFor="movies-sort-select" className="text-xs font-mono text-[#A6A8B0]">
                Sort By:
              </label>
              <select
                id="movies-sort-select"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'newest' | 'trending' | 'rating' | 'price')
                }
                className="min-h-9 bg-[#181A21] border border-[#262932] text-xs text-white rounded-lg px-2.5 py-1 font-mono cursor-pointer"
              >
                <option value="newest">New Releases (Latest Uploads)</option>
                <option value="trending">Trending Now</option>
                <option value="rating">Top Rated</option>
                <option value="price">Lowest Price</option>
              </select>
            </div>
          </div>
        </div>

        {/* Results Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-mono text-[#B8BCC6]">
            <span>
              Showing <span className="text-white font-bold">{filteredMovies.length}</span> titles
            </span>
          </div>

          {loadError ? (
            <div
              role="alert"
              aria-live="assertive"
              className="py-14 px-6 text-center space-y-4 bg-rose-950/30 rounded-3xl border border-rose-500/40"
            >
              <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" aria-hidden="true" />
              <h2 className="text-base font-bold text-white">Failed to load movies</h2>
              <p className="text-xs text-rose-200 max-w-md mx-auto">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadData(true)}
                className="min-h-11 px-5 py-2.5 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Try Again</span>
              </button>
            </div>
          ) : isLoading ? (
            <div
              role="status"
              aria-live="polite"
              aria-label="Loading movies"
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6"
            >
              {Array.from({ length: 12 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="aspect-[2/3] w-full rounded-2xl bg-[#111318] border border-[#262932] animate-pulse"
                />
              ))}
            </div>
          ) : filteredMovies.length === 0 ? (
            <div className="py-20 text-center space-y-3 bg-[#111318] rounded-3xl border border-[#262932]">
              <Film className="w-10 h-10 text-[#A6A8B0] mx-auto" aria-hidden="true" />
              <h2 className="text-base font-bold text-white">No titles match this filter</h2>
              <p className="text-xs text-[#B8BCC6] max-w-sm mx-auto">
                Try resetting genre or DJ filter to browse available movies.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedGenre('All');
                  setSelectedDj('All');
                }}
                className="min-h-11 px-5 py-2 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6 justify-items-center">
              {filteredMovies.map((movie) => (
                <MovieCard key={movie.id} movie={movie} />
              ))}
            </div>
          )}
        </div>
      </main>

      <LazyCustomerModals />
      <CustomerFooter />
    </div>
  );
}
