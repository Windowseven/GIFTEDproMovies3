'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCustomer } from '@/context/CustomerContext';
import {
  Search,
  X,
  Film,
  Mic,
  Grid,
  ArrowRight,
} from 'lucide-react';
import { catalogApi } from '@/lib/api/catalogApi';
import { publicCatalogClient } from '@/lib/api/publicCatalogClient';
import { SearchResultGroup, MovieItem, DjItem, CategoryItem } from '@/types/customer';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';

const QUICK_FILTERS = ['All', 'Action', 'Drama', 'Tanzania', 'Thriller', 'Comedy'];

export function SearchDrawer() {
  const { isSearchOpen, closeSearch } = useCustomer();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [results, setResults] = useState<SearchResultGroup>({
    movies: [],
    series: [],
    djs: [],
    categories: [],
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (isSearchOpen) {
      const focusTimer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(focusTimer);
    }
    const clearTimer = setTimeout(() => {
      setQuery('');
      setResults({ movies: [], series: [], djs: [], categories: [] });
    }, 0);
    return () => clearTimeout(clearTimer);
  }, [isSearchOpen]);

  useEffect(() => {
    if (!query.trim()) {
      const clearTimer = setTimeout(() => {
        setResults({ movies: [], series: [], djs: [], categories: [] });
      }, 0);
      return () => clearTimeout(clearTimer);
    }

    const timer = setTimeout(async () => {
      try {
        const [searchRes, allDjs, allCats] = await Promise.all([
          catalogApi.searchTitles(query.trim(), 10).catch(() => ({ items: [] })),
          publicCatalogClient.getDJs().catch(() => []),
          publicCatalogClient.getCategories().catch(() => []),
        ]);

        const mappedMovies: MovieItem[] = (searchRes.items || []).map((t) => ({
          id: t.id,
          title: t.title,
          originalTitle: t.originalTitle || t.title,
          slug: t.slug,
          releaseYear: t.releaseYear,
          durationMinutes: t.durationMinutes,
          rating: 0,
          posterUrl: t.posterUrl || '/images/placeholders/movie_card_empty.svg',
          backdropUrl: t.backdropUrl || '/images/placeholders/movie_card_empty.svg',
          description: t.description || 'Swahili Translated Movie',
          genres: (t.categories || []).map((c) => c.name),
          countries: (t.countries || []).map((c) => c.name),
          ageRating: '18+',
          streamingStatus: 'streaming_ready',
          downloadStatus: 'download_ready',
          status: 'published',
          isFeatured: false,
          isTrending: false,
          viewsCount: 0,
          purchasesCount: 0,
          downloadsCount: 0,
          publishedAt: t.publishedAt || new Date().toISOString(),
          versions: [],
        }));

        const qLower = query.toLowerCase();
                const matchedDjs: DjItem[] = allDjs
          .filter((d) => (d.name || d.stageName || '').toLowerCase().includes(qLower))
          .map((d) => ({
            id: d.id,
            name: d.name || d.stageName,
            stageName: d.stageName || d.name,
            slug: d.slug,
            avatarUrl: d.avatarUrl || '/images/placeholders/movie_card_empty.svg',
            bio: d.bio || 'Professional commentary master',
            activeTitlesCount: d.activeTitlesCount || 0,
            tier: d.tier || 'Master Commentator',
            contractType: d.contractType || 'Exclusive',
            totalStreams: d.totalStreams || 0,
            status: d.status || 'active',
            colorHex: d.colorHex || '#E50914',
          }));

                const matchedCats: CategoryItem[] = allCats
          .filter((c) => c.name.toLowerCase().includes(qLower))
          .map((c) => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            description: c.description || '',
            displayOrder: c.displayOrder || 0,
            contentCount: c.contentCount || 0,
            isActive: c.isActive !== false,
          }));

        setResults({
          movies: mappedMovies,
          series: [],
          djs: matchedDjs,
          categories: matchedCats,
        });
      } catch (err) {
        console.error('Search drawer error:', err);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  if (!isSearchOpen) return null;

  const totalMatches =
    results.movies.length +
    results.series.length +
    results.djs.length +
    results.categories.length;

  const handleSelectFilter = (filter: string) => {
    setActiveFilter(filter);
    if (filter === 'All') {
      setQuery('');
    } else {
      setQuery(filter);
    }
  };

  const handleFullSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      closeSearch();
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  return (
    <AccessibleDialog
      isOpen={isSearchOpen}
      onClose={closeSearch}
      ariaLabel="Search movies, series, DJs, and categories"
      overlayClassName="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/85 backdrop-blur-xl animate-billboard-fade"
      panelClassName="relative z-10 w-full max-w-2xl bg-[#0E1015] border border-[#262932] rounded-3xl shadow-2xl overflow-hidden animate-modal-enter"
    >
      {/* Search Input Bar */}
      <form onSubmit={handleFullSearch} className="relative flex items-center px-4 sm:px-6 py-3.5 border-b border-[#262932] bg-[#111318]">
        <Search className="w-5 h-5 text-[#B8BCC6] mr-3 shrink-0" aria-hidden="true" />
        <label htmlFor="global-search-input" className="sr-only">
          Search movies, series, DJs, and categories
        </label>
        <input
          id="global-search-input"
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search movies, series, DJs, categories..."
          className="w-full min-h-11 bg-transparent text-white placeholder:text-[#8A8E99] text-sm sm:text-base font-sans"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search query"
            className="min-h-11 min-w-11 flex items-center justify-center rounded-full bg-[#181A21] text-[#B8BCC6] hover:text-white mr-2 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={closeSearch}
          aria-label="Close search dialog"
          className="min-h-11 px-3 text-xs font-mono text-[#B8BCC6] hover:text-white rounded-xl border border-[#262932] bg-[#181A21] cursor-pointer"
        >
          ESC
        </button>
      </form>

      {/* Quick Filter Pills */}
      <div className="px-5 sm:px-6 py-2.5 border-b border-[#262932] bg-[#0B0C10] flex items-center gap-2 overflow-x-auto hide-scrollbar">
        <span className="text-xs font-mono text-[#B8BCC6] uppercase shrink-0">
          Quick:
        </span>
        {QUICK_FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            aria-pressed={activeFilter === filter}
            onClick={() => handleSelectFilter(filter)}
            className={`min-h-9 px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors cursor-pointer ${
              activeFilter === filter
                ? 'bg-[#E50914] text-white font-bold'
                : 'bg-[#181A21] text-[#D1D5DB] hover:text-white border border-[#262932]'
            }`}
          >
            {filter}
          </button>
        ))}
      </div>

      {/* Results Area */}
      <div className="p-4 sm:p-6 max-h-[60vh] overflow-y-auto space-y-6">
        {query.trim() && totalMatches === 0 && (
          <div className="py-12 text-center space-y-3" role="status" aria-live="polite">
            <div className="w-12 h-12 rounded-full bg-[#181A21] border border-[#262932] flex items-center justify-center text-[#B8BCC6] mx-auto">
              <Search className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-white">No matches found</h3>
            <p className="text-xs text-[#B8BCC6] max-w-sm mx-auto">
              Try searching for a different title, voice artist, or genre.
            </p>
          </div>
        )}

        {!query.trim() && (
          <div className="space-y-4 py-4">
            <p className="text-xs font-mono uppercase text-[#B8BCC6] tracking-wider">
              Explore Catalog
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <Link
                href="/movies"
                onClick={closeSearch}
                className="min-h-14 p-3.5 rounded-xl bg-[#111318] border border-[#262932] hover:border-white/25 text-left text-gray-200 hover:text-white transition-colors"
              >
                <Film className="w-4 h-4 text-[#E50914] mb-1.5" aria-hidden="true" />
                <span className="font-semibold block truncate">Browse All Movies</span>
                <span className="text-xs text-[#B8BCC6]">Published Swahili Dubs</span>
              </Link>
              <Link
                href="/djs"
                onClick={closeSearch}
                className="min-h-14 p-3.5 rounded-xl bg-[#111318] border border-[#262932] hover:border-white/25 text-left text-gray-200 hover:text-white transition-colors"
              >
                <Mic className="w-4 h-4 text-[#D6A84F] mb-1.5" aria-hidden="true" />
                <span className="font-semibold block truncate">DJs &amp; Translators</span>
                <span className="text-xs text-[#B8BCC6]">Certified Voice Artists</span>
              </Link>
              <Link
                href="/categories"
                onClick={closeSearch}
                className="min-h-14 p-3.5 rounded-xl bg-[#111318] border border-[#262932] hover:border-white/25 text-left text-gray-200 hover:text-white transition-colors"
              >
                <Grid className="w-4 h-4 text-blue-400 mb-1.5" aria-hidden="true" />
                <span className="font-semibold block truncate">Movies by Genre</span>
                <span className="text-xs text-[#B8BCC6]">Curated Collections</span>
              </Link>
            </div>
          </div>
        )}

        {/* Group 1: Movies */}
        {results.movies.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono uppercase text-[#B8BCC6]">
              <span className="flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
                <span>Movies ({results.movies.length})</span>
              </span>
            </div>
            <div className="divide-y divide-[#262932]/60">
              {results.movies.slice(0, 4).map((movie) => (
                <Link
                  key={movie.id}
                  href={`/movies/${movie.slug}`}
                  onClick={closeSearch}
                  className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-[#181A21] transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-12 rounded-lg bg-[#262932] overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={movie.posterUrl}
                        alt={movie.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-white group-hover:text-[#E50914] transition-colors truncate">
                        {movie.title}
                      </h3>
                      <p className="text-xs text-[#B8BCC6] font-mono mt-0.5 truncate">
                        {movie.releaseYear} {movie.genres.length > 0 ? `• ${movie.genres.join(', ')}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <span className="text-xs font-mono text-emerald-400 font-bold inline-flex items-center gap-1">
                      <span>View</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

          {/* Group 2: DJs / Translators */}
          {results.djs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono uppercase text-gray-400">
                <span className="flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-[#D6A84F]" />
                  <span>DJs &amp; Translators ({results.djs.length})</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {results.djs.slice(0, 4).map((dj) => (
                  <Link
                    key={dj.id}
                    href={`/djs/${dj.slug}`}
                    onClick={closeSearch}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-[#111318] border border-[#262932] hover:border-white/30 transition-all group"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#262932] overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={dj.avatarUrl}
                        alt={dj.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <h5 className="text-xs font-bold text-white group-hover:text-[#D6A84F] transition-colors truncate">
                        {dj.name}
                      </h5>
                      <span className="text-[10px] text-gray-400 font-mono block">
                        {dj.activeTitlesCount} Translated Titles
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Group 3: Categories */}
          {results.categories.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono uppercase text-gray-400">
                <span className="flex items-center gap-1.5">
                  <Grid className="w-3.5 h-3.5 text-blue-400" />
                  <span>Categories ({results.categories.length})</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {results.categories.map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/categories/${cat.slug}`}
                    onClick={closeSearch}
                    className="px-3 py-1.5 rounded-xl bg-[#111318] border border-[#262932] hover:border-blue-500/50 text-xs font-medium text-gray-300 hover:text-white transition-colors"
                  >
                    {cat.name} ({cat.contentCount} titles)
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer with Full Results Link */}
        {query.trim() && totalMatches > 0 && (
          <div className="p-3.5 bg-[#111318] border-t border-[#262932] text-center">
            <Link
              href={`/search?q=${encodeURIComponent(query.trim())}`}
              onClick={closeSearch}
              className="inline-flex items-center gap-2 text-xs font-bold text-[#E50914] hover:underline"
            >
              <span>View all {totalMatches} results in Discovery Page</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
    </AccessibleDialog>
  );
}
