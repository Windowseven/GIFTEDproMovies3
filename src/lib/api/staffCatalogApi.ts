import { apiFetch } from './client';

export interface CreateCategoryPayload {
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
}

export interface UpdateCategoryPayload {
  name?: string;
  slug?: string;
  description?: string;
  displayOrder?: number;
}

export interface CreateCountryPayload {
  code: string;
  name: string;
  flagEmoji?: string;
}

export interface UpdateCountryPayload {
  code?: string;
  name?: string;
  flagEmoji?: string;
}

export interface CreateDjPayload {
  name: string;
  stageName: string;
  slug: string;
  avatarUrl?: string;
  bio?: string;
  colorHex?: string;
}

export interface UpdateDjPayload {
  name?: string;
  stageName?: string;
  slug?: string;
  avatarUrl?: string;
  bio?: string;
  colorHex?: string;
}

export interface CreateContentPayload {
  codeId?: string;
  contentType: 'movie' | 'series';
  title: string;
  originalTitle?: string;
  slug: string;
  releaseYear?: number;
  description?: string;
  posterUrl?: string;
  backdropUrl?: string;
  trailerUrl?: string;
  durationMinutes?: number;
  categoryIds?: string[];
  countryIds?: string[];
}

export interface UpdateContentPayload {
  title?: string;
  originalTitle?: string;
  slug?: string;
  releaseYear?: number;
  description?: string;
  posterUrl?: string;
  backdropUrl?: string;
  trailerUrl?: string;
  durationMinutes?: number;
  categoryIds?: string[];
  countryIds?: string[];
}

export interface CreateMovieEditionPayload {
  djId: string;
  isDefault?: boolean;
}

export interface CreateSeasonPayload {
  seasonNumber: number;
  title?: string;
  isActive?: boolean;
}

export interface CreateEpisodePayload {
  episodeNumber: number;
  title: string;
  durationMinutes?: number;
  description?: string;
  thumbnailUrl?: string;
  djId?: string;
}

export interface StaffEditionRecord {
  id: string;
  djId: string;
  djName: string;
  djStageName: string;
  streamingFileKey: string | null;
  downloadFileKey: string | null;
  streamingStatus: string;
  downloadStatus: string;
  isDefault: boolean;
  isAvailable: boolean;
}

export interface StaffEpisodeRecord {
  id: string;
  seasonId: string;
  episodeNumber: number;
  title: string;
  durationMinutes: number | null;
  description: string | null;
  thumbnailUrl: string | null;
  djId: string | null;
  djStageName: string | null;
  streamingFileKey: string | null;
  downloadFileKey: string | null;
  streamingStatus: string;
  downloadStatus: string;
  status: string;
  isAvailable: boolean;
}

export interface StaffSeasonRecord {
  id: string;
  seasonNumber: number;
  title: string | null;
  isActive: boolean;
  episodes: StaffEpisodeRecord[];
}

export interface StaffCatalogItemRecord {
  id: string;
  codeId: string;
  contentType: 'movie' | 'series';
  title: string;
  originalTitle: string | null;
  slug: string;
  releaseYear: number | null;
  durationMinutes: number | null;
  description: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  trailerUrl: string | null;
  isFeatured: boolean;
  isTrending: boolean;
  status: 'draft' | 'pending_review' | 'published' | 'unpublished' | 'archived';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  categories: { id: string; name: string; slug: string }[];
  countries: { id: string; code: string; name: string; flagEmoji: string | null }[];
  editions: StaffEditionRecord[];
  seasons: StaffSeasonRecord[];
}

export interface StaffTaxonomiesResponse {
  categories: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    displayOrder: number;
    isActive: boolean;
  }[];
  countries: {
    id: string;
    code: string;
    name: string;
    flagEmoji: string | null;
    isActive: boolean;
  }[];
  voiceArtists: {
    id: string;
    name: string;
    stageName: string;
    slug: string;
    avatarUrl: string | null;
    bio: string | null;
    colorHex: string | null;
    isActive: boolean;
  }[];
}

export const staffCatalogApi = {
  // Staff Taxonomies Read (media_team & admin)
  async listTaxonomies(): Promise<StaffTaxonomiesResponse> {
    return apiFetch<StaffTaxonomiesResponse>('/staff/taxonomies');
  },

  // Taxonomies: Categories (Admin-only writes per ARCH-03)
  async createCategory(payload: CreateCategoryPayload) {
    return apiFetch('/staff/taxonomies/categories', {
      method: 'POST',
      body: payload,
    });
  },
  async updateCategory(id: string, payload: UpdateCategoryPayload) {
    return apiFetch(`/staff/taxonomies/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  async deactivateCategory(id: string) {
    return apiFetch(`/staff/taxonomies/categories/${encodeURIComponent(id)}/deactivate`, {
      method: 'POST',
    });
  },
  async deleteCategory(id: string) {
    return apiFetch(`/staff/taxonomies/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Taxonomies: Countries (Admin-only writes per ARCH-03)
  async createCountry(payload: CreateCountryPayload) {
    return apiFetch('/staff/taxonomies/countries', {
      method: 'POST',
      body: payload,
    });
  },
  async updateCountry(id: string, payload: UpdateCountryPayload) {
    return apiFetch(`/staff/taxonomies/countries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  async deactivateCountry(id: string) {
    return apiFetch(`/staff/taxonomies/countries/${encodeURIComponent(id)}/deactivate`, {
      method: 'POST',
    });
  },
  async deleteCountry(id: string) {
    return apiFetch(`/staff/taxonomies/countries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Taxonomies: DJs (Admin-only writes per ARCH-03)
  async createDj(payload: CreateDjPayload) {
    return apiFetch('/staff/taxonomies/djs', {
      method: 'POST',
      body: payload,
    });
  },
  async updateDj(id: string, payload: UpdateDjPayload) {
    return apiFetch(`/staff/taxonomies/djs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  async deactivateDj(id: string) {
    return apiFetch(`/staff/taxonomies/djs/${encodeURIComponent(id)}/deactivate`, {
      method: 'POST',
    });
  },
  async deleteDj(id: string) {
    return apiFetch(`/staff/taxonomies/djs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Staff Catalog Read (ALL lifecycle states)
  async listCatalog(filters?: {
    contentType?: 'movie' | 'series';
    status?: string;
    search?: string;
    limit?: number;
  }): Promise<StaffCatalogItemRecord[]> {
    const params = new URLSearchParams();
    if (filters?.contentType) params.set('contentType', filters.contentType);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return apiFetch<StaffCatalogItemRecord[]>(`/staff/catalog${qs ? `?${qs}` : ''}`);
  },

  async getCatalogItem(id: string): Promise<StaffCatalogItemRecord> {
    return apiFetch<StaffCatalogItemRecord>(`/staff/catalog/${encodeURIComponent(id)}`);
  },

  // System Setting: Publishing Requires Approval
  async getPublishingRequiresApproval(): Promise<{ enabled: boolean }> {
    return apiFetch<{ enabled: boolean }>('/staff/catalog/settings/publishing-requires-approval');
  },
  async setPublishingRequiresApproval(enabled: boolean): Promise<{ success: boolean; enabled: boolean }> {
    return apiFetch<{ success: boolean; enabled: boolean }>('/staff/catalog/settings/publishing-requires-approval', {
      method: 'POST',
      body: { enabled },
    });
  },

  // Content Lifecycle
  async createContent(payload: CreateContentPayload) {
    return apiFetch<{ id: string; slug: string; codeId: string; title: string; originalTitle?: string | null; releaseYear?: number | null; durationMinutes?: number | null; description?: string | null; posterUrl?: string | null; backdropUrl?: string | null; trailerUrl?: string | null; status: string }>('/staff/catalog', {
      method: 'POST',
      body: payload,
    });
  },
  async updateContent(id: string, payload: UpdateContentPayload) {
    return apiFetch(`/staff/catalog/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  async submitForReview(id: string) {
    return apiFetch(`/staff/catalog/${encodeURIComponent(id)}/submit`, {
      method: 'POST',
    });
  },
  async publishContent(id: string) {
    return apiFetch(`/staff/catalog/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
    });
  },
  async unpublishContent(id: string) {
    return apiFetch(`/staff/catalog/${encodeURIComponent(id)}/unpublish`, {
      method: 'POST',
    });
  },
  async archiveContent(id: string) {
    return apiFetch(`/staff/catalog/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
    });
  },
  async restoreToDraft(id: string) {
    return apiFetch(`/staff/catalog/${encodeURIComponent(id)}/restore-to-draft`, {
      method: 'POST',
    });
  },
  async rejectContent(id: string, rejectionReason: string) {
    return apiFetch(`/staff/catalog/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: { rejectionReason },
    });
  },
  async attachMovieEdition(movieId: string, payload: CreateMovieEditionPayload) {
    return apiFetch<{ id: string }>(`/staff/catalog/movies/${encodeURIComponent(movieId)}/editions`, {
      method: 'POST',
      body: payload,
    });
  },
  async createSeriesMetadata(seriesId: string, payload: { leadDjId?: string; totalSeasonsExpected?: number }) {
    return apiFetch(`/staff/catalog/series/${encodeURIComponent(seriesId)}/metadata`, {
      method: 'POST',
      body: payload,
    });
  },
  async createSeason(seriesId: string, payload: CreateSeasonPayload) {
    return apiFetch<{ id: string; seasonNumber: number; title?: string | null }>(`/staff/catalog/series/${encodeURIComponent(seriesId)}/seasons`, {
      method: 'POST',
      body: payload,
    });
  },
  async createEpisode(seasonId: string, payload: CreateEpisodePayload) {
    return apiFetch<{ id: string; episodeNumber: number; title: string }>(`/staff/catalog/seasons/${encodeURIComponent(seasonId)}/episodes`, {
      method: 'POST',
      body: payload,
    });
  },
};
