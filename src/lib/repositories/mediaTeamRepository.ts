import {
  MediaTeamMetrics,
  AttentionItem,
  MediaContentItem,
  SeriesContentItem,
  MediaAssetItem,
  MediaContentStatus,
  MovieVersionItem,
  MediaReadinessStatus,
} from '@/types/mediaTeam';
import {
  staffCatalogApi,
  type StaffCatalogItemRecord,
} from '@/lib/api/staffCatalogApi';

function mapBackendStatusToUi(status: StaffCatalogItemRecord['status']): MediaContentStatus {
  switch (status) {
    case 'published':
      return 'PUBLISHED';
    case 'pending_review':
      return 'READY_FOR_REVIEW';
    case 'archived':
      return 'ARCHIVED';
    default:
      return 'DRAFT';
  }
}

function mapMediaStatus(status: string): MediaReadinessStatus {
  switch (status) {
    case 'ready':
      return 'ready';
    case 'processing':
      return 'processing';
    case 'failed':
      return 'needs_attention';
    default:
      return 'not_available';
  }
}

function mapStaffMovie(record: StaffCatalogItemRecord): MediaContentItem {
  const editions = record.editions || [];
  const versions: MovieVersionItem[] = editions.map((ed) => {
    const sStatus = mapMediaStatus(ed.streamingStatus);
    const dStatus = mapMediaStatus(ed.downloadStatus);
    const readinessStatus: MovieVersionItem['readinessStatus'] =
      sStatus === 'needs_attention' || dStatus === 'needs_attention'
        ? 'needs_attention'
        : dStatus === 'ready' || sStatus === 'ready'
          ? 'ready'
          : 'draft';

    return {
      id: ed.id,
      djId: ed.djId,
      djName: ed.djStageName || ed.djName,
      streamingFileName: ed.streamingFileKey || undefined,
      streamingStatus: sStatus,
      downloadFileName: ed.downloadFileKey || undefined,
      downloadStatus: dStatus,
      readinessStatus,
    };
  });

  const defaultEdition = editions.find((e) => e.isDefault) || editions[0];
  const streamingStatus = defaultEdition ? mapMediaStatus(defaultEdition.streamingStatus) : 'not_available';
  const downloadStatus = defaultEdition ? mapMediaStatus(defaultEdition.downloadStatus) : 'not_available';

  const checklist = {
    basicInfo: Boolean(record.title && record.releaseYear && record.description),
    poster: Boolean(record.posterUrl),
    backdrop: Boolean(record.backdropUrl),
    trailer: Boolean(record.trailerUrl),
    categories: (record.categories || []).length > 0,
    countries: (record.countries || []).length > 0,
    djAssigned: editions.length > 0,
    streamingMedia: editions.some((e) => e.streamingStatus === 'ready'),
    downloadMedia: editions.some((e) => e.downloadStatus === 'ready'),
  };

  const completedChecks = Object.values(checklist).filter(Boolean).length;
  const completenessPercent = Math.round((completedChecks / 9) * 100);

  return {
    id: record.id,
    slug: record.slug,
    codeId: record.codeId,
    title: record.title,
    originalTitle: record.originalTitle || record.title,
    contentType: 'MOVIE',
    releaseYear: record.releaseYear || new Date().getFullYear(),
    durationMinutes: record.durationMinutes || 0,
    description: record.description || '',
    posterUrl: record.posterUrl || '/images/placeholders/movie_card_empty.svg',
    backdropUrl: record.backdropUrl || undefined,
    trailerUrl: record.trailerUrl || undefined,
    categoryNames: (record.categories || []).map((c) => c.name),
    countryNames: (record.countries || []).map((c) => c.name),
    versions,
    streamingStatus,
    downloadStatus,
    completenessPercent,
    checklist,
    status: mapBackendStatusToUi(record.status),
    updatedAt: record.updatedAt,
  };
}

function mapStaffSeries(record: StaffCatalogItemRecord): SeriesContentItem {
  const seasons = (record.seasons || []).map((s) => ({
    id: s.id,
    seasonNumber: s.seasonNumber,
    title: s.title || `Season ${s.seasonNumber}`,
    status: (s.isActive ? 'PUBLISHED' : 'DRAFT') as MediaContentStatus,
    episodes: (s.episodes || []).map((ep) => ({
      id: ep.id,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      durationMinutes: ep.durationMinutes || 0,
      description: ep.description || '',
      thumbnailUrl: ep.thumbnailUrl || undefined,
      djName: ep.djStageName || undefined,
      streamingStatus: mapMediaStatus(ep.streamingStatus),
      downloadStatus: mapMediaStatus(ep.downloadStatus),
      status: ep.status === 'published' ? ('PUBLISHED' as const) : ('DRAFT' as const),
    })),
  }));

  const totalEpisodes = seasons.reduce((sum, s) => sum + s.episodes.length, 0);
  const checklist = {
    basicInfo: Boolean(record.title && record.releaseYear && record.description),
    poster: Boolean(record.posterUrl),
    backdrop: Boolean(record.backdropUrl),
    trailer: Boolean(record.trailerUrl),
    categories: (record.categories || []).length > 0,
    countries: (record.countries || []).length > 0,
    djAssigned: seasons.some((s) => s.episodes.length > 0),
    streamingMedia: (record.seasons || []).some((s) =>
      s.episodes.some((ep) => ep.streamingStatus === 'ready'),
    ),
    downloadMedia: (record.seasons || []).some((s) =>
      s.episodes.some((ep) => ep.downloadStatus === 'ready'),
    ),
  };

  const completedChecks = Object.values(checklist).filter(Boolean).length;

  return {
    id: record.id,
    slug: record.slug,
    codeId: record.codeId,
    title: record.title,
    originalTitle: record.originalTitle || record.title,
    contentType: 'SERIES',
    releaseYear: record.releaseYear || new Date().getFullYear(),
    description: record.description || '',
    posterUrl: record.posterUrl || '/images/placeholders/movie_card_empty.svg',
    backdropUrl: record.backdropUrl || undefined,
    trailerUrl: record.trailerUrl || undefined,
    categoryNames: (record.categories || []).map((c) => c.name),
    countryNames: (record.countries || []).map((c) => c.name),
    seasons,
    totalEpisodes,
    completenessPercent: Math.round((completedChecks / 9) * 100),
    status: mapBackendStatusToUi(record.status),
    updatedAt: record.updatedAt,
  };
}

class MediaTeamRepository {
  async getMetrics(): Promise<MediaTeamMetrics> {
    try {
      const [allContent, taxRes] = await Promise.all([
        staffCatalogApi.listCatalog({ limit: 200 }),
        staffCatalogApi.listTaxonomies(),
      ]);

      const movies = allContent.filter((c) => c.contentType === 'movie');
      const series = allContent.filter((c) => c.contentType === 'series');
      const totalEpisodes = series.reduce(
        (sum, s) => sum + (s.seasons || []).reduce((eSum, season) => eSum + (season.episodes || []).length, 0),
        0,
      );

      const draftCount = allContent.filter((c) => c.status === 'draft').length;
      const readyForReviewCount = allContent.filter((c) => c.status === 'pending_review').length;
      const needsAttentionCount = allContent.filter((c) => {
        if (c.status === 'archived') return false;
        if (c.contentType === 'movie') {
          return (c.editions || []).length === 0 || (c.editions || []).some((e) => e.downloadStatus === 'failed' || e.streamingStatus === 'failed');
        }
        return (c.seasons || []).length === 0;
      }).length;

      return {
        totalMovies: movies.length,
        publishedMovies: movies.filter((m) => m.status === 'published').length,
        totalSeries: series.length,
        totalEpisodes,
        draftCount,
        readyForReviewCount,
        needsAttentionCount,
        activeDjsCount: (taxRes.voiceArtists || []).filter((d) => d.isActive).length,
      };
    } catch {
      return {
        totalMovies: 0,
        publishedMovies: 0,
        totalSeries: 0,
        totalEpisodes: 0,
        draftCount: 0,
        readyForReviewCount: 0,
        needsAttentionCount: 0,
        activeDjsCount: 0,
      };
    }
  }

  async getAttentionItems(): Promise<AttentionItem[]> {
    try {
      const allContent = await staffCatalogApi.listCatalog({ limit: 100 });
      const items: AttentionItem[] = [];

      for (const item of allContent) {
        if (item.status === 'pending_review') {
          items.push({
            id: `att-review-${item.id}`,
            contentId: item.id,
            contentTitle: item.title,
            originalTitle: item.originalTitle || item.title,
            contentType: item.contentType,
            issueType: 'draft_needs_review',
            description: 'Submitted and awaiting Admin publishing approval.',
            severity: 'info',
            timeFormatted: new Date(item.updatedAt).toLocaleDateString(),
            posterUrl: item.posterUrl || '/images/placeholders/movie_card_empty.svg',
            actionUrl: item.contentType === 'movie'
              ? `/media-team/movies/${item.id}/edit`
              : `/media-team/series/${item.id}/edit`,
            resolved: false,
          });
        } else if (
          item.status === 'draft' &&
          item.contentType === 'movie' &&
          (item.editions || []).length === 0
        ) {
          items.push({
            id: `att-ed-${item.id}`,
            contentId: item.id,
            contentTitle: item.title,
            originalTitle: item.originalTitle || item.title,
            contentType: 'movie',
            issueType: 'missing_dj',
            description: 'Draft movie has no DJ edition attached yet.',
            severity: 'warning',
            timeFormatted: new Date(item.updatedAt).toLocaleDateString(),
            posterUrl: item.posterUrl || '/images/placeholders/movie_card_empty.svg',
            actionUrl: `/media-team/movies/${item.id}/edit`,
            resolved: false,
          });
        }
      }

      return items;
    } catch {
      return [];
    }
  }

  async resolveAttentionItem(id: string): Promise<AttentionItem | null> {
    const items = await this.getAttentionItems();
    return items.find((i) => i.id === id) || null;
  }

  async getMovies(filter?: {
    query?: string;
    status?: string;
    category?: string;
    dj?: string;
  }): Promise<MediaContentItem[]> {
    try {
      const records = await staffCatalogApi.listCatalog({
        contentType: 'movie',
        limit: 200,
      });

      let items = records.map(mapStaffMovie);

      if (filter?.status && filter.status !== 'all') {
        items = items.filter((m) => m.status.toLowerCase() === filter.status?.toLowerCase());
      }
      if (filter?.category && filter.category !== 'all') {
        items = items.filter((m) =>
          m.categoryNames.some((c) => c.toLowerCase().includes(filter.category!.toLowerCase())),
        );
      }
      if (filter?.dj && filter.dj !== 'all') {
        items = items.filter((m) =>
          m.versions.some((v) => v.djName.toLowerCase().includes(filter.dj!.toLowerCase())),
        );
      }
      if (filter?.query && filter.query.trim()) {
        const q = filter.query.toLowerCase().trim();
        items = items.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.originalTitle.toLowerCase().includes(q) ||
            m.codeId.toLowerCase().includes(q),
        );
      }
      return items;
    } catch {
      return [];
    }
  }

  async getMovieById(id: string): Promise<MediaContentItem | undefined> {
    try {
      const record = await staffCatalogApi.getCatalogItem(id);
      if (record.contentType !== 'movie') return undefined;
      return mapStaffMovie(record);
    } catch {
      const list = await this.getMovies();
      return list.find((m) => m.id === id || m.slug === id);
    }
  }

  async createMovie(
    data: Partial<MediaContentItem> & { categoryIds?: string[]; countryIds?: string[]; djIds?: string[] },
  ): Promise<MediaContentItem> {
    const tax = await staffCatalogApi.listTaxonomies().catch(() => ({
      categories: [],
      countries: [],
      voiceArtists: [],
    }));

    const resolvedCategoryIds =
      data.categoryIds ??
      (data.categoryNames || [])
        .map((name) => tax.categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id)
        .filter((id): id is string => Boolean(id));

    const resolvedCountryIds =
      data.countryIds ??
      (data.countryNames || [])
        .map((name) => tax.countries.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id)
        .filter((id): id is string => Boolean(id));

    const slug =
      data.slug ||
      (data.title
        ? `${data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`
        : `movie-${Date.now().toString(36)}`);

    const created = await staffCatalogApi.createContent({
      contentType: 'movie',
      title: data.title || 'Untitled Movie',
      originalTitle: data.originalTitle,
      slug,
      releaseYear: data.releaseYear || new Date().getFullYear(),
      description: data.description,
      posterUrl: data.posterUrl,
      backdropUrl: data.backdropUrl,
      trailerUrl: data.trailerUrl,
      durationMinutes: data.durationMinutes || 120,
      categoryIds: resolvedCategoryIds,
      countryIds: resolvedCountryIds,
    });

    // Attach initial DJ editions if provided
    const versionDjIds =
      data.djIds ??
      (data.versions || [])
        .map((v) => v.djId || tax.voiceArtists.find((d) => d.stageName.toLowerCase() === v.djName.toLowerCase())?.id)
        .filter((id): id is string => Boolean(id));

    for (let i = 0; i < versionDjIds.length; i++) {
      await staffCatalogApi
        .attachMovieEdition(created.id, {
          djId: versionDjIds[i]!,
          isDefault: i === 0,
        })
        .catch(() => undefined);
    }

    const hydrated = await staffCatalogApi.getCatalogItem(created.id);
    return mapStaffMovie(hydrated);
  }

  async updateMovie(
    id: string,
    updates: Partial<MediaContentItem> & { categoryIds?: string[]; countryIds?: string[] },
  ): Promise<MediaContentItem> {
    if (updates.status === 'PUBLISHED') {
      await staffCatalogApi.publishContent(id);
    } else if (updates.status === 'READY_FOR_REVIEW') {
      await staffCatalogApi.submitForReview(id);
    } else if (updates.status === 'ARCHIVED') {
      await staffCatalogApi.archiveContent(id);
    }

    const hasMetadata =
      updates.title !== undefined ||
      updates.originalTitle !== undefined ||
      updates.slug !== undefined ||
      updates.releaseYear !== undefined ||
      updates.description !== undefined ||
      updates.posterUrl !== undefined ||
      updates.backdropUrl !== undefined ||
      updates.trailerUrl !== undefined ||
      updates.durationMinutes !== undefined ||
      updates.categoryIds !== undefined ||
      updates.countryIds !== undefined;

    if (hasMetadata) {
      await staffCatalogApi.updateContent(id, {
        title: updates.title,
        originalTitle: updates.originalTitle,
        slug: updates.slug,
        releaseYear: updates.releaseYear,
        description: updates.description,
        posterUrl: updates.posterUrl,
        backdropUrl: updates.backdropUrl,
        trailerUrl: updates.trailerUrl,
        durationMinutes: updates.durationMinutes,
        categoryIds: updates.categoryIds,
        countryIds: updates.countryIds,
      });
    }

    const hydrated = await staffCatalogApi.getCatalogItem(id);
    return mapStaffMovie(hydrated);
  }

  async submitForReview(id: string): Promise<void> {
    await staffCatalogApi.submitForReview(id);
  }

  async publishMovie(id: string): Promise<void> {
    await staffCatalogApi.publishContent(id);
  }

  async archiveMovie(id: string): Promise<void> {
    await staffCatalogApi.archiveContent(id);
  }

  async deleteMovie(id: string): Promise<boolean> {
    try {
      await staffCatalogApi.archiveContent(id);
      return true;
    } catch {
      return false;
    }
  }

  async getSeries(): Promise<SeriesContentItem[]> {
    try {
      const records = await staffCatalogApi.listCatalog({
        contentType: 'series',
        limit: 200,
      });
      return records.map(mapStaffSeries);
    } catch {
      return [];
    }
  }

  async getSeriesById(id: string): Promise<SeriesContentItem | undefined> {
    try {
      const record = await staffCatalogApi.getCatalogItem(id);
      if (record.contentType !== 'series') return undefined;
      return mapStaffSeries(record);
    } catch {
      const list = await this.getSeries();
      return list.find((s) => s.id === id || s.slug === id);
    }
  }

  async createSeries(
    data: Partial<SeriesContentItem> & { categoryIds?: string[]; countryIds?: string[] },
  ): Promise<SeriesContentItem> {
    const tax = await staffCatalogApi.listTaxonomies().catch(() => ({
      categories: [],
      countries: [],
      voiceArtists: [],
    }));

    const resolvedCategoryIds =
      data.categoryIds ??
      (data.categoryNames || [])
        .map((name) => tax.categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id)
        .filter((id): id is string => Boolean(id));

    const resolvedCountryIds =
      data.countryIds ??
      (data.countryNames || [])
        .map((name) => tax.countries.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id)
        .filter((id): id is string => Boolean(id));

    const slug =
      data.slug ||
      (data.title
        ? `${data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`
        : `series-${Date.now().toString(36)}`);

    const created = await staffCatalogApi.createContent({
      contentType: 'series',
      title: data.title || 'Untitled Series',
      originalTitle: data.originalTitle,
      slug,
      releaseYear: data.releaseYear || new Date().getFullYear(),
      description: data.description,
      posterUrl: data.posterUrl,
      backdropUrl: data.backdropUrl,
      trailerUrl: data.trailerUrl,
      categoryIds: resolvedCategoryIds,
      countryIds: resolvedCountryIds,
    });

    // Persist initial seasons & episodes if provided
    for (const season of data.seasons || []) {
      const createdSeason = await staffCatalogApi.createSeason(created.id, {
        seasonNumber: season.seasonNumber,
        title: season.title,
        isActive: true,
      });

      for (const ep of season.episodes || []) {
        await staffCatalogApi.createEpisode(createdSeason.id, {
          episodeNumber: ep.episodeNumber,
          title: ep.title,
          durationMinutes: ep.durationMinutes || undefined,
          description: ep.description || undefined,
          thumbnailUrl: ep.thumbnailUrl || undefined,
        });
      }
    }

    const hydrated = await staffCatalogApi.getCatalogItem(created.id);
    return mapStaffSeries(hydrated);
  }

  async updateSeries(
    id: string,
    data: Partial<SeriesContentItem> & { categoryIds?: string[]; countryIds?: string[] },
  ): Promise<SeriesContentItem> {
    if (data.status === 'PUBLISHED') {
      await staffCatalogApi.publishContent(id);
    } else if (data.status === 'READY_FOR_REVIEW') {
      await staffCatalogApi.submitForReview(id);
    } else if (data.status === 'ARCHIVED') {
      await staffCatalogApi.archiveContent(id);
    }

    await staffCatalogApi.updateContent(id, {
      title: data.title,
      originalTitle: data.originalTitle,
      slug: data.slug,
      releaseYear: data.releaseYear,
      description: data.description,
      posterUrl: data.posterUrl,
      backdropUrl: data.backdropUrl,
      trailerUrl: data.trailerUrl,
      categoryIds: data.categoryIds,
      countryIds: data.countryIds,
    });

    const hydrated = await staffCatalogApi.getCatalogItem(id);
    return mapStaffSeries(hydrated);
  }

  async getMediaAssets(): Promise<MediaAssetItem[]> {
    try {
      const items = await staffCatalogApi.listCatalog({ limit: 100 });
      const assets: MediaAssetItem[] = [];

      for (const item of items) {
        if (item.contentType === 'movie') {
          for (const ed of item.editions || []) {
            if (ed.downloadFileKey || ed.downloadStatus !== 'pending') {
              assets.push({
                id: `${ed.id}-dl`,
                title: `${item.title} (${ed.djStageName}) — Download MP4`,
                fileName: ed.downloadFileKey || 'pending-r2-upload',
                fileSizeMb: 0,
                assetKind: 'DOWNLOAD_FILE',
                associatedTitle: item.title,
                status: mapMediaStatus(ed.downloadStatus),
                uploadedAt: item.updatedAt,
              });
            }
            if (ed.streamingFileKey || ed.streamingStatus !== 'pending') {
              assets.push({
                id: `${ed.id}-st`,
                title: `${item.title} (${ed.djStageName}) — Streaming Master`,
                fileName: ed.streamingFileKey || 'pending-r2-upload',
                fileSizeMb: 0,
                assetKind: 'STREAMING_VIDEO',
                associatedTitle: item.title,
                status: mapMediaStatus(ed.streamingStatus),
                uploadedAt: item.updatedAt,
              });
            }
          }
        } else {
          for (const season of item.seasons || []) {
            for (const ep of season.episodes || []) {
              if (ep.downloadFileKey || ep.downloadStatus !== 'pending') {
                assets.push({
                  id: `${ep.id}-dl`,
                  title: `${item.title} S${season.seasonNumber}E${ep.episodeNumber} — Download MP4`,
                  fileName: ep.downloadFileKey || 'pending-r2-upload',
                  fileSizeMb: 0,
                  assetKind: 'DOWNLOAD_FILE',
                  associatedTitle: item.title,
                  status: mapMediaStatus(ep.downloadStatus),
                  uploadedAt: item.updatedAt,
                });
              }
            }
          }
        }
      }

      return assets;
    } catch {
      return [];
    }
  }
}

export const mediaTeamRepository = new MediaTeamRepository();
