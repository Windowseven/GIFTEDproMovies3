'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { TrailerModal } from '@/components/customer/TrailerModal';
import { LipaModal } from '@/components/customer/LipaModal';
import { SearchDrawer } from '@/components/customer/SearchDrawer';
import { catalogApi } from '@/lib/api/catalogApi';
import { commercialApi } from '@/lib/api/commercialApi';
import { downloadApi } from '@/lib/api/downloadApi';
import type {
  AccessDecision,
  CustomerEpisode,
  CustomerOfferView,
  CustomerSeriesDetail,
} from '@/lib/api/types';
import { useAuth } from '@/context/AuthContext';
import { useCustomer } from '@/context/CustomerContext';
import {
  formatOfferDuration,
  selectCatalogOffers,
  selectSeriesOffers,
} from '@/lib/commercial/checkoutHelpers';
import {
  Tv,
  Play,
  Download,
  Calendar,
  Clock,
  Mic,
  ChevronRight,
  RefreshCw,
  Lock,
  Crown,
  Radio,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Layers,
} from 'lucide-react';

interface SeriesDetailsPageProps {
  params: Promise<{ slug: string }>;
}

export default function SeriesDetailsPage({ params }: SeriesDetailsPageProps) {
  const { slug } = use(params);
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { openLipa, openTrailer, library } = useCustomer();

  const [series, setSeries] = useState<CustomerSeriesDetail | null>(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notFoundState, setNotFoundState] = useState<boolean>(false);

  // Authenticated commercial state
  const [seriesAccess, setSeriesAccess] = useState<AccessDecision | null>(null);
  const [episodeAccessMap, setEpisodeAccessMap] = useState<Record<string, boolean>>({});
  const [seriesOffers, setSeriesOffers] = useState<CustomerOfferView[]>([]);
  const [seasonOffersById, setSeasonOffersById] = useState<Map<string, CustomerOfferView[]>>(new Map());
  const [episodeOffersById, setEpisodeOffersById] = useState<Map<string, CustomerOfferView[]>>(new Map());
  const [catalogOffers, setCatalogOffers] = useState<CustomerOfferView[]>([]);
  const [isLoadingOffers, setIsLoadingOffers] = useState<boolean>(false);

  // Download feedback
  const [downloadingEpisodeId, setDownloadingEpisodeId] = useState<string | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<{ message: string; isError: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadSeries() {
      setIsLoading(true);
      setNotFoundState(false);
      try {
        const res = await catalogApi.getTitleBySlug(slug).catch(() => null);
        if (!res || res.contentType !== 'series') {
          if (!cancelled) setNotFoundState(true);
          return;
        }

        const seriesDetail = res as CustomerSeriesDetail;
        if (!cancelled) {
          setSeries(seriesDetail);
          setSelectedSeasonId(seriesDetail.seasons?.[0]?.id || '');
        }
      } catch {
        if (!cancelled) setNotFoundState(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadSeries();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Load commercial offers & authoritative access when authenticated (Decision A2 + A3)
  useEffect(() => {
    if (!series || !isAuthenticated) {
      return;
    }

    let cancelled = false;
    async function loadCommercialState(detail: CustomerSeriesDetail) {
      setIsLoadingOffers(true);
      try {
        const [rootAccess, hierarchyOffers, catOffers] = await Promise.all([
          commercialApi.checkAccess(detail.id).catch(() => null),
          commercialApi.listOffers({ contentId: detail.id }).catch(() => [] as CustomerOfferView[]),
          commercialApi.listOffers({ targetKind: 'CATALOG' }).catch(() => [] as CustomerOfferView[]),
        ]);

        if (cancelled) return;

        setSeriesAccess(rootAccess);
        const partitioned = selectSeriesOffers(hierarchyOffers, detail.id);
        setSeriesOffers(partitioned.seriesOffers);
        setSeasonOffersById(partitioned.seasonOffersById);
        setEpisodeOffersById(partitioned.episodeOffersById);
        setCatalogOffers(selectCatalogOffers(catOffers));
      } finally {
        if (!cancelled) setIsLoadingOffers(false);
      }
    }

    void loadCommercialState(series);
    return () => {
      cancelled = true;
    };
  }, [series, isAuthenticated, library]);

  // Check episode-level access for the currently selected season (handles independent season/episode purchases)
  useEffect(() => {
    if (!series || !isAuthenticated || !selectedSeasonId || seriesAccess?.granted) return;
    const season = (series.seasons || []).find((s) => s.id === selectedSeasonId);
    if (!season || season.episodes.length === 0) return;

    let cancelled = false;
    async function checkSeasonEpisodes(seriesId: string, seasonId: string, episodes: CustomerEpisode[]) {
      const results = await Promise.all(
        episodes.map(async (ep) => {
          const decision = await commercialApi
            .checkAccess(seriesId, seasonId, ep.id)
            .catch(() => null);
          return [ep.id, Boolean(decision?.granted)] as const;
        }),
      );
      if (!cancelled) {
        const nextMap: Record<string, boolean> = {};
        for (const [epId, granted] of results) {
          nextMap[epId] = granted;
        }
        setEpisodeAccessMap(nextMap);
      }
    }

    void checkSeasonEpisodes(series.id, season.id, season.episodes);
    return () => {
      cancelled = true;
    };
  }, [series, isAuthenticated, selectedSeasonId, seriesAccess, library]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans">
        <CustomerHeader />
        <main id="main-content" className="flex-1 flex flex-col items-center justify-center py-32 space-y-4">
          <RefreshCw className="w-8 h-8 text-[#E50914] animate-spin" />
          <p className="text-xs font-mono text-gray-400">Loading series seasons and episodes...</p>
        </main>
        <CustomerFooter />
      </div>
    );
  }

  if (notFoundState || !series) {
    return (
      <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans">
        <CustomerHeader />
        <main id="main-content" className="flex-1 flex flex-col items-center justify-center py-32 space-y-4 px-4 text-center">
          <Tv className="w-12 h-12 text-gray-600" />
          <h1 className="text-xl font-bold text-white">Series Not Found</h1>
          <p className="text-xs text-gray-400 max-w-sm">
            We could not find the requested series. It may not be published yet.
          </p>
          <Link
            href="/series"
            className="px-5 py-2.5 rounded-full bg-[#E50914] text-white text-xs font-bold"
          >
            Explore Published Series
          </Link>
        </main>
        <CustomerFooter />
      </div>
    );
  }

  const seasons = series.seasons || [];
  const activeSeason = seasons.find((s) => s.id === selectedSeasonId) || seasons[0] || null;
  const activeSeasonOffers = activeSeason ? (seasonOffersById.get(activeSeason.id) ?? []) : [];
  const totalEpisodes = seasons.reduce((sum, s) => sum + (s.episodes?.length || 0), 0);
  const lowestCatalogOffer = catalogOffers[0] || null;
  const backdropUrl = series.backdropUrl || series.posterUrl || '/images/placeholders/movie_card_empty.svg';

  const handleEpisodeDownload = async (ep: CustomerEpisode) => {
    setDownloadingEpisodeId(ep.id);
    setDownloadFeedback(null);
    let attemptId: string | undefined;

    try {
      const res = await downloadApi.authorizeDownload({
        contentId: series.id,
        episodeId: ep.id,
      });

      attemptId = res.attemptId;
      if (!res.authorized || !res.downloadUrl) {
        throw new Error('Download authorization was not granted for this episode.');
      }

      const link = document.createElement('a');
      link.href = res.downloadUrl;
      link.download = res.fileName || `${series.slug}_ep${ep.episodeNumber}.mp4`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      await downloadApi.reportDelivery(res.attemptId, 'COMPLETED').catch(() => undefined);
      setDownloadFeedback({
        message: `Offline MP4 download started for Episode ${ep.episodeNumber}: "${ep.title}".`,
        isError: false,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to authorize episode download. Verify your active pass and quota.';
      setDownloadFeedback({ message: msg, isError: true });
      if (attemptId) {
        await downloadApi.reportDelivery(attemptId, 'FAILED', msg).catch(() => undefined);
      }
    } finally {
      setDownloadingEpisodeId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans selection:bg-[#E50914] selection:text-white">
      <CustomerHeader />

      <main id="main-content" className="flex-1 pb-16 space-y-10">
        {/* Series Hero */}
        <div className="relative w-full min-h-[480px] lg:min-h-[540px] overflow-hidden bg-[#08090C] flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-cover bg-center animate-kenburns"
            style={{ backgroundImage: `url(${backdropUrl})` }}
          />
          <div className="absolute inset-0 scrim-hero z-10 pointer-events-none" />
          <div className="absolute inset-0 scrim-bottom z-10 pointer-events-none" />

          <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-8 space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono text-gray-400">
              <Link href="/" className="hover:text-white">Home</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link href="/series" className="hover:text-white">Series</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-white font-bold">{series.title}</span>
            </div>

            <div className="space-y-4 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#E50914] text-white text-[11px] font-mono font-black uppercase">
                  Swahili Dub Series
                </span>
                <span className="px-2.5 py-0.5 rounded bg-black/60 backdrop-blur-md border border-white/10 text-[11px] font-mono text-emerald-400 font-bold">
                  {seasons.length} Season{seasons.length === 1 ? '' : 's'} • {totalEpisodes} Published Episode{totalEpisodes === 1 ? '' : 's'}
                </span>
                {seriesAccess?.granted && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-[11px] font-mono text-emerald-300 font-bold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Full Series Access Active</span>
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight">
                {series.title}
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-gray-300">
                {series.releaseYear ? (
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                    <span>{series.releaseYear}</span>
                  </span>
                ) : null}
                {series.categories && series.categories.length > 0 && (
                  <>
                    <span>•</span>
                    <span>{series.categories.map((c) => c.name).join(', ')}</span>
                  </>
                )}
                {series.countries && series.countries.length > 0 && (
                  <>
                    <span>•</span>
                    <span>{series.countries.map((c) => c.name).join(', ')}</span>
                  </>
                )}
              </div>

              {series.description && (
                <p className="text-sm text-gray-300 leading-relaxed max-w-2xl">
                  {series.description}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-3">
                {series.trailerUrl && (
                  <button
                    onClick={() => openTrailer(series.title, series.trailerUrl || undefined, series.slug)}
                    className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-2 backdrop-blur-md"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Preview Trailer</span>
                  </button>
                )}

                <span className="px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-300 inline-flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" />
                  <span>Browser Streaming Coming Soon (Phase 8) • Offline Downloads Active</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Commercial Access / Pricing Bar (Decision A2 + A3) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {isAuthLoading || (isAuthenticated && isLoadingOffers) ? (
            <div className="p-6 rounded-2xl bg-[#111318] border border-[#262932] flex items-center gap-3 text-xs font-mono text-gray-400">
              <RefreshCw className="w-4 h-4 animate-spin text-[#E50914]" />
              <span>Loading live series pricing and pass eligibility...</span>
            </div>
          ) : !isAuthenticated ? (
            <div className="p-6 rounded-3xl bg-[#111318] border border-[#262932] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Sign In to View Pricing &amp; Unlock Episodes</h2>
                  <p className="text-xs text-gray-400">
                    Live TZS series, season, episode, and VIP pass pricing is available to signed-in 18+ accounts.
                  </p>
                </div>
              </div>
              <Link
                href={`/login?returnTo=${encodeURIComponent(`/series/${series.slug}`)}`}
                className="shrink-0 px-5 py-2.5 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs font-mono inline-flex items-center gap-2"
              >
                <span>Sign In to View Pricing</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : !seriesAccess?.granted ? (
            <div className="p-6 rounded-3xl bg-[#111318] border border-[#262932] space-y-4">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                Available Access Passes
              </h2>

              <div className="flex flex-wrap gap-3">
                {seriesOffers.map((offer) => {
                  const durationLabel = formatOfferDuration(offer.durationValue, offer.durationUnit);
                  return (
                    <button
                      key={offer.id}
                      onClick={() =>
                        openLipa({
                          offerId: offer.id,
                          contentId: series.id,
                          itemTitle: `${series.title} — ${offer.name || offer.planName}`,
                          itemType: 'series',
                          accessType: 'download',
                          amountTsh: offer.priceTzs,
                          durationLabel,
                          itemSlug: series.slug,
                        })
                      }
                      className="px-5 py-3 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-[#E50914]/25"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {offer.name || 'Full Series Pass'} • TSh {offer.priceTzs.toLocaleString()} ({durationLabel})
                      </span>
                    </button>
                  );
                })}

                {activeSeason &&
                  activeSeasonOffers.map((offer) => {
                    const durationLabel = formatOfferDuration(offer.durationValue, offer.durationUnit);
                    return (
                      <button
                        key={offer.id}
                        onClick={() =>
                          openLipa({
                            offerId: offer.id,
                            contentId: series.id,
                            seasonId: activeSeason.id,
                            itemTitle: `${series.title} — Season ${activeSeason.seasonNumber}`,
                            itemType: 'series',
                            accessType: 'download',
                            amountTsh: offer.priceTzs,
                            durationLabel,
                            itemSlug: series.slug,
                          })
                        }
                        className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2"
                      >
                        <Layers className="w-4 h-4" />
                        <span>
                          Season {activeSeason.seasonNumber} Pass • TSh {offer.priceTzs.toLocaleString()} ({durationLabel})
                        </span>
                      </button>
                    );
                  })}

                {seriesOffers.length === 0 && activeSeasonOffers.length === 0 && lowestCatalogOffer && (
                  <div className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#18150D] border border-[#D6A84F]/40">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#D6A84F] flex items-center gap-1.5">
                        <Crown className="w-4 h-4" />
                        <span>Unlock with a VIP Catalog Pass</span>
                      </p>
                      <p className="text-xs text-gray-300">
                        No standalone series/season offer is currently active. Unlock access via{' '}
                        <strong className="text-white">{lowestCatalogOffer.name || lowestCatalogOffer.planName}</strong>{' '}
                        (TSh {lowestCatalogOffer.priceTzs.toLocaleString()}).
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          openLipa({
                            offerId: lowestCatalogOffer.id,
                            itemTitle: lowestCatalogOffer.name || lowestCatalogOffer.planName,
                            itemType: 'subscription',
                            accessType: 'vip_pass',
                            amountTsh: lowestCatalogOffer.priceTzs,
                            durationLabel: formatOfferDuration(
                              lowestCatalogOffer.durationValue,
                              lowestCatalogOffer.durationUnit,
                            ),
                            itemSlug: lowestCatalogOffer.code,
                          })
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#D6A84F] hover:bg-[#b88c3a] text-black font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <Crown className="w-4 h-4" />
                        <span>Get VIP Pass</span>
                      </button>
                      <Link
                        href="/subscriptions"
                        className="px-4 py-2.5 rounded-xl bg-[#181A21] border border-[#262932] text-gray-200 font-mono text-xs font-bold"
                      >
                        All Passes
                      </Link>
                    </div>
                  </div>
                )}

                {seriesOffers.length === 0 && activeSeasonOffers.length === 0 && !lowestCatalogOffer && (
                  <p className="text-xs text-gray-400 font-mono">
                    No active series, season, or catalog offers are configured yet. Check individual episodes below or visit{' '}
                    <Link href="/subscriptions" className="text-[#D6A84F] underline">VIP Passes</Link>.
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {downloadFeedback && (
            <div
              className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
                downloadFeedback.isError
                  ? 'bg-red-950/40 border-red-500/40 text-red-300'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              }`}
            >
              {downloadFeedback.isError ? (
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              )}
              <span>{downloadFeedback.message}</span>
            </div>
          )}

          {/* Seasons Tabs & Published Episodes */}
          {seasons.length === 0 ? (
            <div className="p-10 rounded-3xl bg-[#111318] border border-[#262932] text-center space-y-2">
              <Layers className="w-8 h-8 text-gray-600 mx-auto" />
              <p className="text-sm font-bold text-white">No Active Seasons Published Yet</p>
              <p className="text-xs text-gray-400">
                Episodes will appear here once published by our Media Team.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                {seasons.map((season) => {
                  const isActive = activeSeason?.id === season.id;
                  return (
                    <button
                      key={season.id}
                      onClick={() => setSelectedSeasonId(season.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-colors border ${
                        isActive
                          ? 'bg-[#E50914] border-[#E50914] text-white'
                          : 'bg-[#111318] border-[#262932] text-gray-400 hover:text-white'
                      }`}
                    >
                      Season {season.seasonNumber}
                      {season.title ? ` — ${season.title}` : ''} ({season.episodes.length})
                    </button>
                  );
                })}
              </div>

              {activeSeason && activeSeason.episodes.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#111318] border border-[#262932] text-center text-xs text-gray-400 font-mono">
                  No published episodes available in Season {activeSeason.seasonNumber} yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {(activeSeason?.episodes || []).map((ep) => {
                    const isEpisodeUnlocked = Boolean(seriesAccess?.granted || episodeAccessMap[ep.id]);
                    const epOffer = (episodeOffersById.get(ep.id) ?? [])[0] || null;

                    return (
                      <div
                        key={ep.id}
                        className="p-5 rounded-2xl bg-[#111318] border border-[#262932] hover:border-white/20 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                            <span className="px-2 py-0.5 rounded bg-[#181A21] border border-[#262932] text-white font-bold">
                              EP {ep.episodeNumber}
                            </span>
                            {ep.durationMinutes ? (
                              <span className="text-gray-400 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {ep.durationMinutes} min
                              </span>
                            ) : null}
                            {ep.dj?.stageName && (
                              <span className="text-[#D6A84F] inline-flex items-center gap-1">
                                <Mic className="w-3 h-3" />
                                {ep.dj.stageName}
                              </span>
                            )}
                            {isEpisodeUnlocked && (
                              <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Unlocked
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-white">{ep.title}</h3>
                          {ep.description && (
                            <p className="text-xs text-gray-400 leading-relaxed">{ep.description}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {!isAuthenticated ? (
                            <Link
                              href={`/login?returnTo=${encodeURIComponent(`/series/${series.slug}`)}`}
                              className="px-4 py-2 rounded-xl bg-[#181A21] hover:bg-[#262932] border border-[#262932] text-gray-200 text-xs font-mono font-bold inline-flex items-center gap-1.5"
                            >
                              <Lock className="w-3.5 h-3.5 text-amber-400" />
                              <span>Sign In for Pricing</span>
                            </Link>
                          ) : isEpisodeUnlocked ? (
                            <button
                              onClick={() => handleEpisodeDownload(ep)}
                              disabled={downloadingEpisodeId === ep.id}
                              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {downloadingEpisodeId === ep.id ? 'Authorizing...' : 'Download MP4'}
                              </span>
                            </button>
                          ) : epOffer ? (
                            <button
                              onClick={() =>
                                openLipa({
                                  offerId: epOffer.id,
                                  contentId: series.id,
                                  seasonId: activeSeason?.id,
                                  episodeId: ep.id,
                                  itemTitle: `${series.title} — Ep ${ep.episodeNumber}: ${ep.title}`,
                                  itemType: 'series',
                                  accessType: 'download',
                                  amountTsh: epOffer.priceTzs,
                                  djName: ep.dj?.stageName,
                                  durationLabel: formatOfferDuration(
                                    epOffer.durationValue,
                                    epOffer.durationUnit,
                                  ),
                                  itemSlug: series.slug,
                                })
                              }
                              className="px-4 py-2.5 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Unlock Ep • TSh {epOffer.priceTzs.toLocaleString()}</span>
                            </button>
                          ) : lowestCatalogOffer ? (
                            <Link
                              href="/subscriptions"
                              className="px-4 py-2 rounded-xl bg-[#18150D] hover:bg-[#262114] border border-[#D6A84F]/40 text-[#D6A84F] text-xs font-mono font-bold inline-flex items-center gap-1.5"
                            >
                              <Crown className="w-3.5 h-3.5" />
                              <span>Via VIP Pass</span>
                            </Link>
                          ) : (
                            <span className="px-3 py-2 rounded-xl bg-[#181A21] border border-[#262932] text-gray-500 text-[11px] font-mono">
                              Offer Pending
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <TrailerModal />
      <LipaModal />
      <SearchDrawer />
      <CustomerFooter />
    </div>
  );
}
