import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateOrderPollOutcome,
  formatOfferDuration,
  resolveMatchingOfferId,
  selectCatalogOffers,
  selectMovieOffers,
  selectSeriesOffers,
  type OfferCandidate,
} from './checkoutHelpers.ts';

const SAMPLE_OFFERS: OfferCandidate[] = [
  {
    id: 'offer-draft-movie-1',
    status: 'draft',
    targetKind: 'MOVIE',
    targetMovieContentId: 'movie-1',
    priceTzs: 2000,
  },
  {
    id: 'offer-active-movie-2',
    status: 'active',
    targetKind: 'MOVIE',
    targetMovieContentId: 'movie-2',
    priceTzs: 2500,
  },
  {
    id: 'offer-active-series-1',
    status: 'active',
    targetKind: 'SERIES',
    targetSeriesContentId: 'series-1',
    priceTzs: 5000,
  },
  {
    id: 'offer-active-season-1',
    status: 'active',
    targetKind: 'SEASON',
    targetSeasonId: 'season-1',
    priceTzs: 3000,
  },
  {
    id: 'offer-active-episode-1',
    status: 'active',
    targetKind: 'EPISODE',
    targetEpisodeId: 'episode-1',
    priceTzs: 1000,
  },
  {
    id: 'offer-active-catalog-7d',
    status: 'active',
    targetKind: 'CATALOG',
    priceTzs: 4000,
  },
  {
    id: 'offer-active-catalog-30d',
    status: 'active',
    targetKind: 'CATALOG',
    priceTzs: 10000,
  },
];

test('resolveMatchingOfferId prefers explicit offerId when provided', () => {
  const id = resolveMatchingOfferId(
    { offerId: 'explicit-offer-123', itemType: 'movie', contentId: 'movie-1', amountTsh: 2000 },
    SAMPLE_OFFERS,
  );
  assert.equal(id, 'explicit-offer-123');
});

test('resolveMatchingOfferId fails closed when selected movie has no active offer (never substitutes unrelated offer)', () => {
  const id = resolveMatchingOfferId(
    { itemType: 'movie', contentId: 'movie-1', amountTsh: 2000 },
    SAMPLE_OFFERS,
  );
  assert.equal(id, null);
});

test('resolveMatchingOfferId matches exact active movie, series, season, and episode offers by target ID', () => {
  assert.equal(
    resolveMatchingOfferId(
      { itemType: 'movie', contentId: 'movie-2', amountTsh: 2500 },
      SAMPLE_OFFERS,
    ),
    'offer-active-movie-2',
  );
  assert.equal(
    resolveMatchingOfferId(
      { itemType: 'series', contentId: 'series-1', amountTsh: 5000 },
      SAMPLE_OFFERS,
    ),
    'offer-active-series-1',
  );
  assert.equal(
    resolveMatchingOfferId(
      { itemType: 'series', contentId: 'series-1', seasonId: 'season-1', amountTsh: 3000 },
      SAMPLE_OFFERS,
    ),
    'offer-active-season-1',
  );
  assert.equal(
    resolveMatchingOfferId(
      { itemType: 'series', contentId: 'series-1', seasonId: 'season-1', episodeId: 'episode-1', amountTsh: 1000 },
      SAMPLE_OFFERS,
    ),
    'offer-active-episode-1',
  );
  assert.equal(
    resolveMatchingOfferId(
      { itemType: 'series', contentId: 'series-1', episodeId: 'episode-missing', amountTsh: 1000 },
      SAMPLE_OFFERS,
    ),
    null,
  );
});

test('resolveMatchingOfferId matches subscription CATALOG offer by priceTzs', () => {
  assert.equal(
    resolveMatchingOfferId(
      { itemType: 'subscription', amountTsh: 10000 },
      SAMPLE_OFFERS,
    ),
    'offer-active-catalog-30d',
  );
});

test('selectMovieOffers, selectSeriesOffers, and selectCatalogOffers partition active offers strictly', () => {
  assert.deepEqual(
    selectMovieOffers(SAMPLE_OFFERS, 'movie-1').map((o) => o.id),
    [],
  );
  assert.deepEqual(
    selectMovieOffers(SAMPLE_OFFERS, 'movie-2').map((o) => o.id),
    ['offer-active-movie-2'],
  );

  const seriesPartition = selectSeriesOffers(SAMPLE_OFFERS, 'series-1');
  assert.deepEqual(
    seriesPartition.seriesOffers.map((o) => o.id),
    ['offer-active-series-1'],
  );
  assert.deepEqual(
    (seriesPartition.seasonOffersById.get('season-1') ?? []).map((o) => o.id),
    ['offer-active-season-1'],
  );
  assert.deepEqual(
    (seriesPartition.episodeOffersById.get('episode-1') ?? []).map((o) => o.id),
    ['offer-active-episode-1'],
  );

  assert.deepEqual(
    selectCatalogOffers(SAMPLE_OFFERS).map((o) => o.id),
    ['offer-active-catalog-7d', 'offer-active-catalog-30d'],
  );
});

test('formatOfferDuration formats singular and plural hours/days cleanly', () => {
  assert.equal(formatOfferDuration(1, 'HOUR'), '1 Hour Access');
  assert.equal(formatOfferDuration(48, 'HOUR'), '48 Hours Access');
  assert.equal(formatOfferDuration(1, 'DAY'), '1 Day Access');
  assert.equal(formatOfferDuration(30, 'DAY'), '30 Days Access');
});

test('evaluateOrderPollOutcome never treats polling timeout as paid success', () => {
  assert.equal(evaluateOrderPollOutcome('PAID', 1), 'paid');
  assert.equal(evaluateOrderPollOutcome('CANCELLED', 3), 'terminal_failure');
  assert.equal(evaluateOrderPollOutcome('EXPIRED', 5), 'terminal_failure');
  assert.equal(evaluateOrderPollOutcome('FAILED', 5), 'terminal_failure');
  assert.equal(evaluateOrderPollOutcome('PENDING_PAYMENT', 29, 30), 'continue');
  assert.equal(evaluateOrderPollOutcome('PENDING_PAYMENT', 30, 30), 'timeout');
  assert.equal(evaluateOrderPollOutcome(null, 30, 30), 'timeout');
});
