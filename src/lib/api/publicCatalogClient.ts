import { catalogApi } from './catalogApi';
import type { CustomerTitleCard, PublicTaxonomiesResponse } from './types';
import type { MovieItem, CategoryItem, CountryItem, DjItem } from '@/types/customer';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const TITLES_TTL_MS = 30_000;
const TAXONOMIES_TTL_MS = 60_000;

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

async function cachedFetch<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const pending = inFlight.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const promise = fetcher()
    .then((value) => {
      cache.set(key, { value, expiresAt: Date.now() + ttlMs });
      inFlight.delete(key);
      return value;
    })
    .catch((err) => {
      inFlight.delete(key);
      throw err;
    });

  inFlight.set(key, promise);
  return promise;
}

export function mapPublicTitleToMovieItem(t: CustomerTitleCard): MovieItem {
  return {
    id: t.id,
    title: t.title,
    originalTitle: t.originalTitle || t.title,
    slug: t.slug,
    releaseYear: t.releaseYear || new Date().getFullYear(),
    durationMinutes: t.durationMinutes || 0,
    posterUrl: t.posterUrl || '/images/placeholders/movie_card_empty.svg',
    backdropUrl: t.backdropUrl || t.posterUrl || '/images/placeholders/movie_card_empty.svg',
    trailerUrl: t.trailerUrl || undefined,
    description: t.description || '',
    genres: (t.categories || []).map((c) => c.name),
    countries: (t.countries || []).map((c) => c.name),
    ageRating: '18+',
    rating: 0,
    streamingStatus: 'streaming_ready',
    downloadStatus: 'download_ready',
    status: 'published',
    isFeatured: false,
    isTrending: false,
    versions: [],
    viewsCount: 0,
    purchasesCount: 0,
    downloadsCount: 0,
    publishedAt: t.publishedAt,
  };
}

export const publicCatalogClient = {
  invalidate(): void {
    cache.clear();
    inFlight.clear();
  },

  async getTaxonomiesRaw(): Promise<PublicTaxonomiesResponse> {
    return cachedFetch('taxonomies', TAXONOMIES_TTL_MS, () => catalogApi.getTaxonomies());
  },

  async getCategories(): Promise<CategoryItem[]> {
    const tax = await this.getTaxonomiesRaw();
    return (tax.categories || []).map((c, idx) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description || `${c.name} collection`,
      displayOrder: idx + 1,
      contentCount: 0,
      isActive: true,
    }));
  },

  async getCountries(): Promise<CountryItem[]> {
    const tax = await this.getTaxonomiesRaw();
    return (tax.countries || []).map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      flagEmoji: c.flagEmoji || '🌍',
      contentCount: 0,
      isActive: true,
    }));
  },

  async getDJs(): Promise<DjItem[]> {
    const tax = await this.getTaxonomiesRaw();
    return (tax.voiceArtists || []).map((d) => ({
      id: d.id,
      name: d.name || d.stageName,
      stageName: d.stageName,
      slug: d.slug,
      avatarUrl: d.avatarUrl || '/images/placeholders/movie_card_empty.svg',
      bio: d.bio || 'Approved Swahili translation voice artist.',
      tier: 'Approved',
      contractType: 'Standard',
      activeTitlesCount: 0,
      totalStreams: 0,
      status: 'active',
      colorHex: d.colorHex || '#D6A84F',
    }));
  },

  async getMovies(limit = 40): Promise<MovieItem[]> {
    return cachedFetch(`movies:${limit}`, TITLES_TTL_MS, async () => {
      const res = await catalogApi.listTitles({ type: 'movie', limit });
      return (res.items || []).map(mapPublicTitleToMovieItem);
    });
  },

  async getMoviesByCategory(categoryId: string, limit = 50): Promise<MovieItem[]> {
    return cachedFetch(`movies:cat:${categoryId}:${limit}`, TITLES_TTL_MS, async () => {
      const res = await catalogApi.listTitles({ type: 'movie', categoryId, limit });
      return (res.items || []).map(mapPublicTitleToMovieItem);
    });
  },

  async getMoviesByDj(djId: string, limit = 50): Promise<MovieItem[]> {
    return cachedFetch(`movies:dj:${djId}:${limit}`, TITLES_TTL_MS, async () => {
      const res = await catalogApi.listTitles({ type: 'movie', djId, limit });
      return (res.items || []).map(mapPublicTitleToMovieItem);
    });
  },

  async searchTitles(q: string, limit = 20): Promise<MovieItem[]> {
    const cleaned = q.trim();
    if (!cleaned) return this.getMovies(limit);
    return cachedFetch(`search:${cleaned.toLowerCase()}:${limit}`, 15_000, async () => {
      const res = await catalogApi.searchTitles(cleaned, limit);
      return (res.items || []).map(mapPublicTitleToMovieItem);
    });
  },
};
