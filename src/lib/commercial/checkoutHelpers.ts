export interface OfferCandidate {
  id: string;
  code?: string;
  name?: string;
  status?: string;
  targetKind?: string;
  targetMovieContentId?: string | null;
  targetSeriesContentId?: string | null;
  targetSeasonId?: string | null;
  targetEpisodeId?: string | null;
  catalogPolicyType?: string | null;
  priceTzs?: number;
  planName?: string;
  durationValue?: number;
  durationUnit?: 'HOUR' | 'DAY' | string;
  downloadLimit?: number | null;
  deviceLimit?: number | null;
}

export interface OfferResolutionTarget {
  offerId?: string;
  itemType: 'movie' | 'series' | 'subscription';
  contentId?: string;
  seasonId?: string;
  episodeId?: string;
  amountTsh: number;
}

/**
 * Formats backend plan duration values cleanly for display.
 */
export function formatOfferDuration(
  durationValue: number,
  durationUnit: 'HOUR' | 'DAY' | string,
): string {
  const unitUpper = String(durationUnit).toUpperCase();
  if (unitUpper === 'HOUR') {
    return `${durationValue} ${durationValue === 1 ? 'Hour' : 'Hours'} Access`;
  }
  return `${durationValue} ${durationValue === 1 ? 'Day' : 'Days'} Access`;
}

/**
 * Returns only active offers from a candidate list.
 */
export function filterActiveOffers<T extends OfferCandidate>(
  offers: readonly T[] | null | undefined,
): T[] {
  return (offers ?? []).filter(
    (o) => o.status === 'active' || o.status === 'ACTIVE',
  );
}

/**
 * Selects active standalone offers targeting a specific movie.
 */
export function selectMovieOffers<T extends OfferCandidate>(
  offers: readonly T[] | null | undefined,
  movieContentId: string,
): T[] {
  return filterActiveOffers(offers).filter(
    (o) => o.targetKind === 'MOVIE' && o.targetMovieContentId === movieContentId,
  );
}

/**
 * Selects active standalone offers targeting a series, a specific season, or a specific episode.
 */
export function selectSeriesOffers<T extends OfferCandidate>(
  offers: readonly T[] | null | undefined,
  seriesContentId: string,
): {
  seriesOffers: T[];
  seasonOffersById: Map<string, T[]>;
  episodeOffersById: Map<string, T[]>;
} {
  const active = filterActiveOffers(offers);
  const seriesOffers = active.filter(
    (o) => o.targetKind === 'SERIES' && o.targetSeriesContentId === seriesContentId,
  );
  const seasonOffersById = new Map<string, T[]>();
  const episodeOffersById = new Map<string, T[]>();

  for (const offer of active) {
    if (offer.targetKind === 'SEASON' && offer.targetSeasonId) {
      const list = seasonOffersById.get(offer.targetSeasonId) ?? [];
      list.push(offer);
      seasonOffersById.set(offer.targetSeasonId, list);
    } else if (offer.targetKind === 'EPISODE' && offer.targetEpisodeId) {
      const list = episodeOffersById.get(offer.targetEpisodeId) ?? [];
      list.push(offer);
      episodeOffersById.set(offer.targetEpisodeId, list);
    }
  }

  return { seriesOffers, seasonOffersById, episodeOffersById };
}

/**
 * Selects active CATALOG (VIP / bundle) offers.
 */
export function selectCatalogOffers<T extends OfferCandidate>(
  offers: readonly T[] | null | undefined,
): T[] {
  return filterActiveOffers(offers).filter((o) => o.targetKind === 'CATALOG');
}

/**
 * Resolves the exact active commercial offer matching the user's selected item.
 * Fails closed (returns null) instead of substituting an unrelated offer.
 */
export function resolveMatchingOfferId(
  target: OfferResolutionTarget,
  offers: readonly OfferCandidate[] | null | undefined,
): string | null {
  if (target.offerId && target.offerId.trim().length > 0) {
    return target.offerId.trim();
  }

  const activeOffers = filterActiveOffers(offers);

  if (target.itemType === 'subscription') {
    const exactPriceMatch = activeOffers.find(
      (o) =>
        o.targetKind === 'CATALOG' &&
        (target.amountTsh <= 0 || o.priceTzs === target.amountTsh),
    );
    const catalogFallback = activeOffers.find((o) => o.targetKind === 'CATALOG');
    return (exactPriceMatch ?? catalogFallback)?.id ?? null;
  }

  if (target.itemType === 'movie' && target.contentId) {
    return (
      activeOffers.find(
        (o) =>
          o.targetKind === 'MOVIE' &&
          o.targetMovieContentId === target.contentId,
      )?.id ?? null
    );
  }

  if (target.itemType === 'series') {
    if (target.episodeId) {
      return (
        activeOffers.find(
          (o) =>
            o.targetKind === 'EPISODE' &&
            o.targetEpisodeId === target.episodeId,
        )?.id ?? null
      );
    }
    if (target.seasonId) {
      return (
        activeOffers.find(
          (o) =>
            o.targetKind === 'SEASON' &&
            o.targetSeasonId === target.seasonId,
        )?.id ?? null
      );
    }
    if (target.contentId) {
      return (
        activeOffers.find(
          (o) =>
            o.targetKind === 'SERIES' &&
            o.targetSeriesContentId === target.contentId,
        )?.id ?? null
      );
    }
  }

  return null;
}

export type OrderPollResolution = 'paid' | 'terminal_failure' | 'timeout' | 'continue';

/**
 * Evaluates a single checkout polling tick. Never treats timeout as payment success.
 */
export function evaluateOrderPollOutcome(
  orderStatus: string | null | undefined,
  attemptNumber: number,
  maxAttempts = 30,
): OrderPollResolution {
  if (orderStatus === 'PAID') {
    return 'paid';
  }
  if (
    orderStatus === 'FAILED' ||
    orderStatus === 'CANCELLED' ||
    orderStatus === 'EXPIRED'
  ) {
    return 'terminal_failure';
  }
  if (attemptNumber >= maxAttempts) {
    return 'timeout';
  }
  return 'continue';
}
