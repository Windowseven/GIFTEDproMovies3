import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { DRIZZLE_DATABASE } from "../../../infrastructure/database/database.tokens.js";
import type { ApplicationDatabase } from "../../../infrastructure/database/database.module.js";
import { CatalogRepository } from "../repositories/catalog.repository.js";
import { AuditService } from "../../audit/audit.service.js";
import {
  InvalidContentTypeException,
  InvalidHierarchyException,
  ContentNotFoundException,
  SlugCollisionException,
} from "../catalog.errors.js";
import type { CreateContentDto } from "../dto/create-content.dto.js";
import type { UpdateContentDto } from "../dto/update-content.dto.js";
import type { CreateMovieEditionDto } from "../dto/create-movie-edition.dto.js";
import type { UpdateMovieEditionDto } from "../dto/update-movie-edition.dto.js";
import type { CreateSeriesMetadataDto } from "../dto/create-series-metadata.dto.js";
import type { CreateSeasonDto } from "../dto/create-season.dto.js";
import type { CreateEpisodeDto } from "../dto/create-episode.dto.js";
import type { UpdateEpisodeDto } from "../dto/update-episode.dto.js";
import type { ContentRecord } from "../../../infrastructure/database/schemas/content.schema.js";
import type { MovieEditionRecord } from "../../../infrastructure/database/schemas/movie-editions.schema.js";
import type { SeriesMetadataRecord } from "../../../infrastructure/database/schemas/series-metadata.schema.js";
import type { SeasonRecord } from "../../../infrastructure/database/schemas/seasons.schema.js";
import type { EpisodeRecord } from "../../../infrastructure/database/schemas/episodes.schema.js";

export interface StaffCatalogQuery {
  contentType?: "movie" | "series";
  status?: "draft" | "pending_review" | "published" | "unpublished" | "archived";
  search?: string;
  limit?: number;
}

export interface StaffEditionView {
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

export interface StaffEpisodeView {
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

export interface StaffSeasonView {
  id: string;
  seasonNumber: number;
  title: string | null;
  isActive: boolean;
  episodes: StaffEpisodeView[];
}

export interface StaffCatalogItemView {
  id: string;
  codeId: string;
  contentType: "movie" | "series";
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
  status: "draft" | "pending_review" | "published" | "unpublished" | "archived";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  categories: { id: string; name: string; slug: string }[];
  countries: { id: string; code: string; name: string; flagEmoji: string | null }[];
  editions: StaffEditionView[];
  seasons: StaffSeasonView[];
}

const VALID_STAFF_CONTENT_TYPES = new Set(["movie", "series"]);
const VALID_STAFF_STATUSES = new Set([
  "draft",
  "pending_review",
  "published",
  "unpublished",
  "archived",
]);

@Injectable()
export class PolymorphicCatalogService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: ApplicationDatabase,
    private readonly repository: CatalogRepository,
    private readonly audit: AuditService,
  ) {}

  // =========================================================================
  // CONTENT MANAGEMENT
  // =========================================================================

  async createContent(
    dto: CreateContentDto,
    actorId: string,
  ): Promise<ContentRecord> {
    return await this.db.transaction(async (tx) => {
      const existingSlug = await this.repository.findContentBySlug(tx, dto.slug);
      if (existingSlug) {
        throw new SlugCollisionException("A catalog item with this slug already exists.");
      }

      const codeId = await this.repository.generateUniqueCodeId(tx);

      const content = await this.repository.insertContent(tx, {
        codeId,
        contentType: dto.contentType,
        title: dto.title,
        originalTitle: dto.originalTitle ?? null,
        slug: dto.slug,
        releaseYear: dto.releaseYear ?? null,
        durationMinutes: dto.durationMinutes ?? null,
        description: dto.description ?? null,
        posterUrl: dto.posterUrl ?? null,
        backdropUrl: dto.backdropUrl ?? null,
        trailerUrl: dto.trailerUrl ?? null,
        isFeatured: dto.isFeatured ?? false,
        isTrending: dto.isTrending ?? false,
        status: "draft",
        createdBy: actorId,
      });

      if (dto.categoryIds && dto.categoryIds.length > 0) {
        await this.repository.syncCategories(tx, content.id, dto.categoryIds);
      }

      if (dto.countryIds && dto.countryIds.length > 0) {
        await this.repository.syncCountries(tx, content.id, dto.countryIds);
      }

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "CONTENT_CREATE",
        resourceType: "content",
        resourceId: content.id,
        metadata: {
          contentType: content.contentType,
          slug: content.slug,
          codeId: content.codeId,
        },
        failClosed: true,
      });

      return content;
    });
  }

  async updateContentMetadata(
    contentId: string,
    dto: UpdateContentDto,
    actorId: string,
  ): Promise<ContentRecord> {
    return await this.db.transaction(async (tx) => {
      const locked = await this.repository.lockContentForUpdate(tx, contentId);
      if (!locked) {
        throw new ContentNotFoundException("The requested catalog item was not found.");
      }

      if (dto.slug && dto.slug.toLowerCase() !== locked.slug.toLowerCase()) {
        const slugConflict = await this.repository.findContentBySlug(tx, dto.slug);
        if (slugConflict && slugConflict.id !== contentId) {
          throw new SlugCollisionException("A catalog item with this slug already exists.");
        }
      }

      // NOTE: contentType is strictly excluded from update payload to guarantee immutability
      const updated = await this.repository.updateContent(tx, contentId, {
        title: dto.title ?? locked.title,
        originalTitle: dto.originalTitle !== undefined ? dto.originalTitle : locked.originalTitle,
        slug: dto.slug ?? locked.slug,
        releaseYear: dto.releaseYear !== undefined ? dto.releaseYear : locked.releaseYear,
        durationMinutes: dto.durationMinutes !== undefined ? dto.durationMinutes : locked.durationMinutes,
        description: dto.description !== undefined ? dto.description : locked.description,
        posterUrl: dto.posterUrl !== undefined ? dto.posterUrl : locked.posterUrl,
        backdropUrl: dto.backdropUrl !== undefined ? dto.backdropUrl : locked.backdropUrl,
        trailerUrl: dto.trailerUrl !== undefined ? dto.trailerUrl : locked.trailerUrl,
        isFeatured: dto.isFeatured !== undefined ? dto.isFeatured : locked.isFeatured,
        isTrending: dto.isTrending !== undefined ? dto.isTrending : locked.isTrending,
      });

      if (dto.categoryIds !== undefined) {
        await this.repository.syncCategories(tx, contentId, dto.categoryIds);
      }

      if (dto.countryIds !== undefined) {
        await this.repository.syncCountries(tx, contentId, dto.countryIds);
      }

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "CONTENT_METADATA_UPDATE",
        resourceType: "content",
        resourceId: contentId,
        metadata: {
          title: updated.title,
          slug: updated.slug,
        },
        failClosed: true,
      });

      return updated;
    });
  }

  // =========================================================================
  // MOVIE EDITIONS (Strict Polymorphic Enforcement)
  // =========================================================================

  async attachMovieEdition(
    movieId: string,
    dto: CreateMovieEditionDto,
    actorId: string,
  ): Promise<MovieEditionRecord> {
    return await this.db.transaction(async (tx) => {
      // Canonical lock order: content FOR UPDATE -> movie_editions FOR UPDATE ORDER BY id ASC
      const content = await this.repository.lockContentForUpdate(tx, movieId);
      if (!content) {
        throw new ContentNotFoundException("Movie not found");
      }

      if (content.contentType !== "movie") {
        throw new InvalidContentTypeException("Cannot attach movie edition to series content");
      }

      // If new edition is marked as default, lock all editions for movie and demote existing default
      if (dto.isDefault) {
        const existingEditions = await this.repository.lockMovieEditionsForUpdate(tx, movieId);
        for (const edition of existingEditions) {
          if (edition.isDefault) {
            await this.repository.updateMovieEdition(tx, edition.id, { isDefault: false });
          }
        }
      }

      const edition = await this.repository.insertMovieEdition(tx, {
        movieId,
        djId: dto.djId,
        streamingFileKey: dto.streamingFileKey ?? null,
        downloadFileKey: dto.downloadFileKey ?? null,
        streamingStatus: dto.streamingStatus ?? "pending",
        downloadStatus: dto.downloadStatus ?? "pending",
        isDefault: dto.isDefault ?? false,
        isAvailable: dto.isAvailable ?? true,
      });

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "MOVIE_EDITION_CREATE",
        resourceType: "movie_edition",
        resourceId: edition.id,
        metadata: {
          movieId,
          djId: edition.djId,
          isDefault: edition.isDefault,
        },
        failClosed: true,
      });

      return edition;
    });
  }

  async updateMovieEdition(
    movieId: string,
    editionId: string,
    dto: UpdateMovieEditionDto,
    actorId: string,
  ): Promise<MovieEditionRecord> {
    return await this.db.transaction(async (tx) => {
      // Canonical lock order: content FOR UPDATE -> movie_editions FOR UPDATE
      const content = await this.repository.lockContentForUpdate(tx, movieId);
      if (!content) {
        throw new ContentNotFoundException("Movie not found");
      }

      if (content.contentType !== "movie") {
        throw new InvalidContentTypeException("Target content is not a movie");
      }

      const edition = await this.repository.lockMovieEditionForUpdate(tx, editionId);
      if (!edition || edition.movieId !== movieId) {
        throw new ContentNotFoundException("Movie edition not found on specified movie");
      }

      const updated = await this.repository.updateMovieEdition(tx, editionId, {
        streamingFileKey: dto.streamingFileKey !== undefined ? dto.streamingFileKey : edition.streamingFileKey,
        downloadFileKey: dto.downloadFileKey !== undefined ? dto.downloadFileKey : edition.downloadFileKey,
        streamingStatus: dto.streamingStatus ?? edition.streamingStatus,
        downloadStatus: dto.downloadStatus ?? edition.downloadStatus,
        isAvailable: dto.isAvailable !== undefined ? dto.isAvailable : edition.isAvailable,
      });

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "MOVIE_EDITION_UPDATE",
        resourceType: "movie_edition",
        resourceId: editionId,
        metadata: {
          movieId,
          streamingStatus: updated.streamingStatus,
          downloadStatus: updated.downloadStatus,
          isAvailable: updated.isAvailable,
        },
        failClosed: true,
      });

      return updated;
    });
  }

  async repointDefaultEdition(
    movieId: string,
    targetEditionId: string,
    actorId: string,
  ): Promise<MovieEditionRecord> {
    return await this.db.transaction(async (tx) => {
      // Canonical lock order: content FOR UPDATE -> movie_editions FOR UPDATE ORDER BY id ASC
      const content = await this.repository.lockContentForUpdate(tx, movieId);
      if (!content) {
        throw new ContentNotFoundException("Movie not found");
      }

      if (content.contentType !== "movie") {
        throw new InvalidContentTypeException("Target content is not a movie");
      }

      const editions = await this.repository.lockMovieEditionsForUpdate(tx, movieId);
      const target = editions.find((e) => e.id === targetEditionId);
      if (!target) {
        throw new ContentNotFoundException("Target edition not found for this movie");
      }

      for (const edition of editions) {
        if (edition.isDefault && edition.id !== targetEditionId) {
          await this.repository.updateMovieEdition(tx, edition.id, {
            isDefault: false,
          });
        }
      }

      await this.repository.updateMovieEdition(tx, targetEditionId, {
        isDefault: true,
        isAvailable: true,
      });

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "MOVIE_DEFAULT_EDITION_CHANGE",
        resourceType: "movie_edition",
        resourceId: targetEditionId,
        metadata: {
          movieId,
          previousDefaultId: editions.find((e) => e.isDefault)?.id ?? null,
          newDefaultId: targetEditionId,
        },
        failClosed: true,
      });

      return {
        ...target,
        isDefault: true,
        isAvailable: true,
      };
    });
  }

  // =========================================================================
  // SERIES METADATA, SEASONS & EPISODES (Strict Polymorphic Enforcement)
  // =========================================================================

  async attachSeriesMetadata(
    seriesId: string,
    dto: CreateSeriesMetadataDto,
    actorId: string,
  ): Promise<SeriesMetadataRecord> {
    return await this.db.transaction(async (tx) => {
      const content = await this.repository.lockContentForKeyShare(tx, seriesId);
      if (!content) {
        throw new ContentNotFoundException("Series not found");
      }

      if (content.contentType !== "series") {
        throw new InvalidContentTypeException("Cannot attach series metadata to movie content");
      }

      const meta = await this.repository.upsertSeriesMetadata(tx, seriesId, dto.leadDjId);

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "CONTENT_METADATA_UPDATE",
        resourceType: "series_metadata",
        resourceId: seriesId,
        metadata: {
          leadDjId: meta.leadDjId,
        },
        failClosed: true,
      });

      return meta;
    });
  }

  async createSeason(
    seriesId: string,
    dto: CreateSeasonDto,
    actorId: string,
  ): Promise<SeasonRecord> {
    return await this.db.transaction(async (tx) => {
      const content = await this.repository.lockContentForKeyShare(tx, seriesId);
      if (!content) {
        throw new ContentNotFoundException("Series not found");
      }

      if (content.contentType !== "series") {
        throw new InvalidContentTypeException("Cannot create season for movie content");
      }

      const season = await this.repository.insertSeason(tx, {
        seriesId,
        seasonNumber: dto.seasonNumber,
        title: dto.title ?? `Season ${dto.seasonNumber}`,
        isActive: dto.isActive ?? true,
      });

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "SEASON_CREATE",
        resourceType: "season",
        resourceId: season.id,
        metadata: {
          seriesId,
          seasonNumber: season.seasonNumber,
        },
        failClosed: true,
      });

      return season;
    });
  }

  async attachEpisode(
    seasonId: string,
    dto: CreateEpisodeDto,
    actorId: string,
  ): Promise<EpisodeRecord> {
    return await this.db.transaction(async (tx) => {
      // Step 1: Non-locking discovery probe to identify candidate series
      const candidateSeriesId = await this.repository.probeSeasonSeriesId(seasonId);
      if (!candidateSeriesId) {
        throw new ContentNotFoundException("Season not found");
      }

      // Step 2: Acquire Level 1 lock on parent content (Series)
      const content = await this.repository.lockContentForKeyShare(tx, candidateSeriesId);
      if (!content) {
        throw new ContentNotFoundException("Series not found");
      }

      // Step 3: Acquire Level 2 lock on parent season
      const season = await this.repository.lockSeasonForKeyShare(tx, seasonId);
      if (!season) {
        throw new ContentNotFoundException("Season not found");
      }

      // Step 4: Authoritative Post-Lock Validation on locked rows
      if (content.contentType !== "series") {
        throw new InvalidContentTypeException("Cannot attach episode to non-series content");
      }

      if (season.seriesId !== content.id) {
        throw new InvalidHierarchyException("Season does not belong to the locked series");
      }

      // Step 5: Insert episode (Level 3)
      const episode = await this.repository.insertEpisode(tx, {
        seasonId,
        episodeNumber: dto.episodeNumber,
        title: dto.title,
        durationMinutes: dto.durationMinutes ?? null,
        description: dto.description ?? null,
        thumbnailUrl: dto.thumbnailUrl ?? null,
        djId: dto.djId ?? null,
        streamingFileKey: dto.streamingFileKey ?? null,
        downloadFileKey: dto.downloadFileKey ?? null,
        streamingStatus: dto.streamingStatus ?? "pending",
        downloadStatus: dto.downloadStatus ?? "pending",
        isAvailable: dto.isAvailable ?? true,
        status: dto.status ?? "draft",
      });

      // Step 6: In-transaction mandatory audit record
      await this.audit.recordEvent({
        tx,
        actorId,
        action: "EPISODE_ATTACH",
        resourceType: "episode",
        resourceId: episode.id,
        metadata: {
          seasonId,
          seriesId: content.id,
          episodeNumber: episode.episodeNumber,
        },
        failClosed: true,
      });

      return episode;
    });
  }

  async updateEpisode(
    seasonId: string,
    episodeId: string,
    dto: UpdateEpisodeDto,
    actorId: string,
  ): Promise<EpisodeRecord> {
    return await this.db.transaction(async (tx) => {
      const candidateSeriesId = await this.repository.probeSeasonSeriesId(seasonId);
      if (!candidateSeriesId) {
        throw new ContentNotFoundException("Season not found");
      }

      const content = await this.repository.lockContentForKeyShare(tx, candidateSeriesId);
      if (!content || content.contentType !== "series") {
        throw new InvalidContentTypeException("Invalid series hierarchy");
      }

      const season = await this.repository.lockSeasonForKeyShare(tx, seasonId);
      if (!season || season.seriesId !== content.id) {
        throw new InvalidHierarchyException("Season does not belong to the series");
      }

      const episode = await this.repository.lockEpisodeForUpdate(tx, episodeId);
      if (!episode || episode.seasonId !== seasonId) {
        throw new ContentNotFoundException("Episode not found in season");
      }

      const updated = await this.repository.updateEpisode(tx, episodeId, {
        title: dto.title ?? episode.title,
        durationMinutes: dto.durationMinutes !== undefined ? dto.durationMinutes : episode.durationMinutes,
        description: dto.description !== undefined ? dto.description : episode.description,
        thumbnailUrl: dto.thumbnailUrl !== undefined ? dto.thumbnailUrl : episode.thumbnailUrl,
        djId: dto.djId !== undefined ? dto.djId : episode.djId,
        streamingFileKey: dto.streamingFileKey !== undefined ? dto.streamingFileKey : episode.streamingFileKey,
        downloadFileKey: dto.downloadFileKey !== undefined ? dto.downloadFileKey : episode.downloadFileKey,
        streamingStatus: dto.streamingStatus ?? episode.streamingStatus,
        downloadStatus: dto.downloadStatus ?? episode.downloadStatus,
        isAvailable: dto.isAvailable !== undefined ? dto.isAvailable : episode.isAvailable,
        status: dto.status ?? episode.status,
      });

      await this.audit.recordEvent({
        tx,
        actorId,
        action: "EPISODE_AVAILABILITY_CHANGE",
        resourceType: "episode",
        resourceId: episodeId,
        metadata: {
          seasonId,
          seriesId: content.id,
          isAvailable: updated.isAvailable,
          status: updated.status,
        },
        failClosed: true,
      });

      return updated;
    });
  }

  // =========================================================================
  // STAFF READ / LISTING QUERIES (ALL LIFECYCLE STATES)
  // =========================================================================

  async listStaffCatalog(query: StaffCatalogQuery = {}): Promise<StaffCatalogItemView[]> {
    const conditions = [sql`TRUE`];

    if (query.contentType) {
      if (!VALID_STAFF_CONTENT_TYPES.has(query.contentType)) {
        throw new BadRequestException("contentType must be 'movie' or 'series'.");
      }
      conditions.push(sql`c.content_type = ${query.contentType}::content_type`);
    }

    if (query.status) {
      if (!VALID_STAFF_STATUSES.has(query.status)) {
        throw new BadRequestException(
          "status must be one of draft, pending_review, published, unpublished, archived.",
        );
      }
      conditions.push(sql`c.status = ${query.status}::content_status`);
    }

    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim()}%`;
      conditions.push(
        sql`(c.title ILIKE ${pattern} OR COALESCE(c.original_title, '') ILIKE ${pattern} OR c.slug ILIKE ${pattern} OR c.code_id ILIKE ${pattern})`,
      );
    }

    const limit = Math.min(Math.max(Number(query.limit ?? 100) || 100, 1), 200);
    const whereClause = sql.join(conditions, sql` AND `);

    const contentResult = await this.db.execute<{
      id: string;
      code_id: string;
      content_type: "movie" | "series";
      title: string;
      original_title: string | null;
      slug: string;
      release_year: number | null;
      duration_minutes: number | null;
      description: string | null;
      poster_url: string | null;
      backdrop_url: string | null;
      trailer_url: string | null;
      is_featured: boolean;
      is_trending: boolean;
      status: "draft" | "pending_review" | "published" | "unpublished" | "archived";
      published_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(sql`
      SELECT
        c.id, c.code_id, c.content_type, c.title, c.original_title, c.slug,
        c.release_year, c.duration_minutes, c.description, c.poster_url,
        c.backdrop_url, c.trailer_url, c.is_featured, c.is_trending,
        c.status, c.published_at, c.created_at, c.updated_at
      FROM content c
      WHERE ${whereClause}
      ORDER BY c.updated_at DESC, c.id DESC
      LIMIT ${limit}
    `);

    const rows = contentResult.rows ?? [];
    if (rows.length === 0) {
      return [];
    }

    return await this.hydrateStaffCatalogRows(rows);
  }

  async getStaffCatalogItem(contentId: string): Promise<StaffCatalogItemView> {
    const contentResult = await this.db.execute<{
      id: string;
      code_id: string;
      content_type: "movie" | "series";
      title: string;
      original_title: string | null;
      slug: string;
      release_year: number | null;
      duration_minutes: number | null;
      description: string | null;
      poster_url: string | null;
      backdrop_url: string | null;
      trailer_url: string | null;
      is_featured: boolean;
      is_trending: boolean;
      status: "draft" | "pending_review" | "published" | "unpublished" | "archived";
      published_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(sql`
      SELECT
        c.id, c.code_id, c.content_type, c.title, c.original_title, c.slug,
        c.release_year, c.duration_minutes, c.description, c.poster_url,
        c.backdrop_url, c.trailer_url, c.is_featured, c.is_trending,
        c.status, c.published_at, c.created_at, c.updated_at
      FROM content c
      WHERE c.id = ${contentId}::uuid
      LIMIT 1
    `);

    const rows = contentResult.rows ?? [];
    if (rows.length === 0) {
      throw new ContentNotFoundException("The requested catalog item was not found.");
    }

    const hydrated = await this.hydrateStaffCatalogRows(rows);
    return hydrated[0]!;
  }

  private async hydrateStaffCatalogRows(
    rows: {
      id: string;
      code_id: string;
      content_type: "movie" | "series";
      title: string;
      original_title: string | null;
      slug: string;
      release_year: number | null;
      duration_minutes: number | null;
      description: string | null;
      poster_url: string | null;
      backdrop_url: string | null;
      trailer_url: string | null;
      is_featured: boolean;
      is_trending: boolean;
      status: "draft" | "pending_review" | "published" | "unpublished" | "archived";
      published_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }[],
  ): Promise<StaffCatalogItemView[]> {
    const contentIds = rows.map((r) => r.id);
    const idParams = sql.join(
      contentIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    );

    const [categoriesRes, countriesRes, editionsRes, seasonsRes] = await Promise.all([
      this.db.execute<{
        content_id: string;
        id: string;
        name: string;
        slug: string;
      }>(sql`
        SELECT cc.content_id, cat.id, cat.name, cat.slug
        FROM content_categories cc
        INNER JOIN categories cat ON cat.id = cc.category_id
        WHERE cc.content_id IN (${idParams})
        ORDER BY cat.name ASC
      `),
      this.db.execute<{
        content_id: string;
        id: string;
        code: string;
        name: string;
        flag_emoji: string | null;
      }>(sql`
        SELECT cco.content_id, co.id, co.code, co.name, co.flag_emoji
        FROM content_countries cco
        INNER JOIN countries co ON co.id = cco.country_id
        WHERE cco.content_id IN (${idParams})
        ORDER BY co.name ASC
      `),
      this.db.execute<{
        movie_id: string;
        id: string;
        dj_id: string;
        dj_name: string;
        dj_stage_name: string;
        streaming_file_key: string | null;
        download_file_key: string | null;
        streaming_status: string;
        download_status: string;
        is_default: boolean;
        is_available: boolean;
      }>(sql`
        SELECT
          me.movie_id, me.id, me.dj_id,
          dj.name AS dj_name, dj.stage_name AS dj_stage_name,
          me.streaming_file_key, me.download_file_key,
          me.streaming_status, me.download_status,
          me.is_default, me.is_available
        FROM movie_editions me
        INNER JOIN dj_voice_artists dj ON dj.id = me.dj_id
        WHERE me.movie_id IN (${idParams})
        ORDER BY me.is_default DESC, dj.stage_name ASC
      `),
      this.db.execute<{
        series_id: string;
        id: string;
        season_number: number;
        title: string | null;
        is_active: boolean;
      }>(sql`
        SELECT s.series_id, s.id, s.season_number, s.title, s.is_active
        FROM seasons s
        WHERE s.series_id IN (${idParams})
        ORDER BY s.season_number ASC
      `),
    ]);

    const seasonRows = seasonsRes.rows ?? [];
    const episodesBySeason = new Map<string, StaffEpisodeView[]>();

    if (seasonRows.length > 0) {
      const seasonIdParams = sql.join(
        seasonRows.map((s) => sql`${s.id}::uuid`),
        sql`, `,
      );
      const episodesRes = await this.db.execute<{
        id: string;
        season_id: string;
        episode_number: number;
        title: string;
        duration_minutes: number | null;
        description: string | null;
        thumbnail_url: string | null;
        dj_id: string | null;
        dj_stage_name: string | null;
        streaming_file_key: string | null;
        download_file_key: string | null;
        streaming_status: string;
        download_status: string;
        status: string;
        is_available: boolean;
      }>(sql`
        SELECT
          ep.id, ep.season_id, ep.episode_number, ep.title,
          ep.duration_minutes, ep.description, ep.thumbnail_url,
          ep.dj_id, dj.stage_name AS dj_stage_name,
          ep.streaming_file_key, ep.download_file_key,
          ep.streaming_status, ep.download_status,
          ep.status, ep.is_available
        FROM episodes ep
        LEFT JOIN dj_voice_artists dj ON dj.id = ep.dj_id
        WHERE ep.season_id IN (${seasonIdParams})
        ORDER BY ep.episode_number ASC
      `);

      for (const ep of episodesRes.rows ?? []) {
        const list = episodesBySeason.get(ep.season_id) ?? [];
        list.push({
          id: ep.id,
          seasonId: ep.season_id,
          episodeNumber: ep.episode_number,
          title: ep.title,
          durationMinutes: ep.duration_minutes,
          description: ep.description,
          thumbnailUrl: ep.thumbnail_url,
          djId: ep.dj_id,
          djStageName: ep.dj_stage_name,
          streamingFileKey: ep.streaming_file_key,
          downloadFileKey: ep.download_file_key,
          streamingStatus: ep.streaming_status,
          downloadStatus: ep.download_status,
          status: ep.status,
          isAvailable: ep.is_available,
        });
        episodesBySeason.set(ep.season_id, list);
      }
    }

    const categoriesByContent = new Map<string, { id: string; name: string; slug: string }[]>();
    for (const c of categoriesRes.rows ?? []) {
      const list = categoriesByContent.get(c.content_id) ?? [];
      list.push({ id: c.id, name: c.name, slug: c.slug });
      categoriesByContent.set(c.content_id, list);
    }

    const countriesByContent = new Map<
      string,
      { id: string; code: string; name: string; flagEmoji: string | null }[]
    >();
    for (const co of countriesRes.rows ?? []) {
      const list = countriesByContent.get(co.content_id) ?? [];
      list.push({ id: co.id, code: co.code, name: co.name, flagEmoji: co.flag_emoji });
      countriesByContent.set(co.content_id, list);
    }

    const editionsByMovie = new Map<string, StaffEditionView[]>();
    for (const ed of editionsRes.rows ?? []) {
      const list = editionsByMovie.get(ed.movie_id) ?? [];
      list.push({
        id: ed.id,
        djId: ed.dj_id,
        djName: ed.dj_name,
        djStageName: ed.dj_stage_name,
        streamingFileKey: ed.streaming_file_key,
        downloadFileKey: ed.download_file_key,
        streamingStatus: ed.streaming_status,
        downloadStatus: ed.download_status,
        isDefault: ed.is_default,
        isAvailable: ed.is_available,
      });
      editionsByMovie.set(ed.movie_id, list);
    }

    const seasonsBySeries = new Map<string, StaffSeasonView[]>();
    for (const s of seasonRows) {
      const list = seasonsBySeries.get(s.series_id) ?? [];
      list.push({
        id: s.id,
        seasonNumber: s.season_number,
        title: s.title,
        isActive: s.is_active,
        episodes: episodesBySeason.get(s.id) ?? [],
      });
      seasonsBySeries.set(s.series_id, list);
    }

    return rows.map((row) => ({
      id: row.id,
      codeId: row.code_id,
      contentType: row.content_type,
      title: row.title,
      originalTitle: row.original_title,
      slug: row.slug,
      releaseYear: row.release_year,
      durationMinutes: row.duration_minutes,
      description: row.description,
      posterUrl: row.poster_url,
      backdropUrl: row.backdrop_url,
      trailerUrl: row.trailer_url,
      isFeatured: row.is_featured,
      isTrending: row.is_trending,
      status: row.status,
      publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      categories: categoriesByContent.get(row.id) ?? [],
      countries: countriesByContent.get(row.id) ?? [],
      editions: editionsByMovie.get(row.id) ?? [],
      seasons: seasonsBySeries.get(row.id) ?? [],
    }));
  }
}
