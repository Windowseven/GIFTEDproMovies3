'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { ContentRail } from '@/components/customer/ContentRail';
import { TrailerModal } from '@/components/customer/TrailerModal';
import { LipaModal } from '@/components/customer/LipaModal';
import { SearchDrawer } from '@/components/customer/SearchDrawer';
import { catalogApi } from '@/lib/api/catalogApi';
import { commercialApi } from '@/lib/api/commercialApi';
import { downloadApi } from '@/lib/api/downloadApi';
import type {
  AccessDecision,
  CustomerMovieDetail,
  CustomerOfferView,
  CustomerTitleCard,
} from '@/lib/api/types';
import { MovieItem } from '@/types/customer';
import { useAuth } from '@/context/AuthContext';
import { useCustomer } from '@/context/CustomerContext';
import {
  formatOfferDuration,
  selectCatalogOffers,
  selectMovieOffers,
} from '@/lib/commercial/checkoutHelpers';
import {
  Play,
  Download,
  Film,
  Clock,
  Mic,
  CheckCircle2,
  Calendar,
  Globe,
  ChevronRight,
  RefreshCw,
  Lock,
  Crown,
  Radio,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';

interface MovieDetailsPageProps {
  params: Promise<{ slug: string }>;
}

function mapTitleCardToMovieItem(card: CustomerTitleCard): MovieItem {
  return {
    id: card.id,
    title: card.title,
    originalTitle: card.originalTitle || card.title,
    slug: card.slug,
    releaseYear: card.releaseYear || 2024,
    durationMinutes: card.durationMinutes || 0,
    posterUrl: card.posterUrl || '/images/placeholders/movie_card_empty.svg',
    backdropUrl: card.backdropUrl || card.posterUrl || '/images/placeholders/movie_card_empty.svg',
    trailerUrl: card.trailerUrl || undefined,
    description: card.description || '',
    genres: (card.categories || []).map((c) => c.name),
    countries: (card.countries || []).map((c) => c.name),
    ageRating: '18+',
    rating: 0,
    streamingStatus: 'streaming_ready',
    downloadStatus: 'download_ready',
    status: 'published',
    isFeatured: false,
    isTrending: false,
    viewsCount: 0,
    purchasesCount: 0,
    downloadsCount: 0,
    publishedAt: card.publishedAt,
    versions: [],
  };
}

export default function MovieDetailsPage({ params }: MovieDetailsPageProps) {
  const { slug } = use(params);
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { openLipa, openTrailer, library } = useCustomer();

  const [detail, setDetail] = useState<CustomerMovieDetail | null>(null);
  const [relatedMovies, setRelatedMovies] = useState<MovieItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notFoundState, setNotFoundState] = useState<boolean>(false);
  const [selectedEditionId, setSelectedEditionId] = useState<string>('');

  // Authenticated commercial state (Decision A2 + A3)
  const [accessDecision, setAccessDecision] = useState<AccessDecision | null>(null);
  const [movieOffers, setMovieOffers] = useState<CustomerOfferView[]>([]);
  const [catalogOffers, setCatalogOffers] = useState<CustomerOfferView[]>([]);
  const [isLoadingOffers, setIsLoadingOffers] = useState<boolean>(false);

  // Download state
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<{ message: string; isError: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadMovieDetail() {
      setIsLoading(true);
      setNotFoundState(false);
      try {
        const res = await catalogApi.getTitleBySlug(slug).catch(() => null);
        if (!res || res.contentType !== 'movie') {
          if (!cancelled) setNotFoundState(true);
          return;
        }

        const movieDetail = res as CustomerMovieDetail;
        const editions = movieDetail.editions || [];
        const defaultEdition = editions.find((e) => e.isDefault) || editions[0];

        if (!cancelled) {
          setDetail(movieDetail);
          setSelectedEditionId(defaultEdition?.id || '');
        }

        const primaryCategoryId = movieDetail.categories?.[0]?.id;
        const relatedRes = await catalogApi
          .listTitles({
            type: 'movie',
            categoryId: primaryCategoryId,
            limit: 12,
          })
          .catch(() => ({ items: [] as CustomerTitleCard[] }));

        if (!cancelled) {
          const related = (relatedRes.items || [])
            .filter((item) => item.id !== movieDetail.id)
            .slice(0, 8)
            .map(mapTitleCardToMovieItem);
          setRelatedMovies(related);
        }
      } catch {
        if (!cancelled) setNotFoundState(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadMovieDetail();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Load authoritative access & active offers ONLY when authenticated (PO Decision A3)
  useEffect(() => {
    if (!detail || !isAuthenticated) {
      return;
    }

    let cancelled = false;
    async function loadCommercialState(contentId: string) {
      setIsLoadingOffers(true);
      try {
        const [access, titleOfferList, catalogOfferList] = await Promise.all([
          commercialApi.checkAccess(contentId).catch(() => null),
          commercialApi.listOffers({ contentId }).catch(() => [] as CustomerOfferView[]),
          commercialApi.listOffers({ targetKind: 'CATALOG' }).catch(() => [] as CustomerOfferView[]),
        ]);

        if (!cancelled) {
          setAccessDecision(access);
          setMovieOffers(selectMovieOffers(titleOfferList, contentId));
          setCatalogOffers(selectCatalogOffers(catalogOfferList));
        }
      } finally {
        if (!cancelled) setIsLoadingOffers(false);
      }
    }

    void loadCommercialState(detail.id);
    return () => {
      cancelled = true;
    };
  }, [detail, isAuthenticated, library]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans">
        <CustomerHeader />
        <main id="main-content" className="flex-1 flex flex-col items-center justify-center py-32 space-y-4">
          <RefreshCw className="w-8 h-8 text-[#E50914] animate-spin" />
          <p className="text-xs font-mono text-gray-400">Retrieving movie details and DJ editions...</p>
        </main>
        <CustomerFooter />
      </div>
    );
  }

  if (notFoundState || !detail) {
    return (
      <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans">
        <CustomerHeader />
        <main id="main-content" className="flex-1 flex flex-col items-center justify-center py-32 space-y-4 px-4 text-center">
          <Film className="w-12 h-12 text-gray-600" />
          <h1 className="text-xl font-bold text-white">Movie Not Found</h1>
          <p className="text-xs text-gray-400 max-w-sm">
            We could not find the requested movie. It may be currently offline or unpublished.
          </p>
          <Link
            href="/movies"
            className="px-5 py-2.5 rounded-full bg-[#E50914] text-white text-xs font-bold shadow-lg shadow-[#E50914]/20 hover:scale-105 transition-transform"
          >
            Explore Available Catalog
          </Link>
        </main>
        <CustomerFooter />
      </div>
    );
  }

  const editions = detail.editions || [];
  const activeEdition = editions.find((ed) => ed.id === selectedEditionId) || editions[0] || null;
  const hasAccess = Boolean(accessDecision?.granted);
  const lowestCatalogOffer = catalogOffers[0] || null;
  const posterUrl = detail.posterUrl || '/images/placeholders/movie_card_empty.svg';
  const backdropUrl = detail.backdropUrl || posterUrl;

  const handleTriggerDownload = async () => {
    setIsDownloading(true);
    setDownloadFeedback(null);
    let attemptId: string | undefined;

    try {
      const res = await downloadApi.authorizeDownload({
        contentId: detail.id,
        editionId: activeEdition?.id,
      });

      attemptId = res.attemptId;
      if (!res.authorized || !res.downloadUrl) {
        throw new Error('Download authorization was not granted. Please verify your active pass.');
      }

      const a = document.createElement('a');
      a.href = res.downloadUrl;
      a.download = res.fileName || `${detail.slug}_mobile.mp4`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      await downloadApi.reportDelivery(res.attemptId, 'COMPLETED').catch(() => undefined);
      setDownloadFeedback({
        message: `Offline MP4 download started for "${detail.title}". Presigned link valid for ${res.expiresInSeconds || 900}s.`,
        isError: false,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Download authorization failed. An active pass or download quota is required.';
      setDownloadFeedback({ message: msg, isError: true });
      if (attemptId) {
        await downloadApi.reportDelivery(attemptId, 'FAILED', msg).catch(() => undefined);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans selection:bg-[#E50914] selection:text-white">
      <CustomerHeader />

      <main id="main-content" className="flex-1 pb-16 space-y-10">
        {/* 1. Cinematic Hero Section */}
        <div className="relative w-full min-h-[540px] lg:min-h-[620px] overflow-hidden bg-[#08090C] flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-cover bg-center animate-kenburns"
            style={{ backgroundImage: `url(${backdropUrl})` }}
          />
          <div className="absolute inset-0 scrim-hero z-10 pointer-events-none" />
          <div className="absolute inset-0 scrim-bottom z-10 pointer-events-none" />

          <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-10">
            <div className="flex items-center gap-2 text-xs font-mono text-gray-400 mb-6">
              <Link href="/" className="hover:text-white">Home</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link href="/movies" className="hover:text-white">Movies</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-white font-bold truncate">{detail.title}</span>
            </div>

            <div className="flex flex-col md:flex-row items-start gap-8 lg:gap-12">
              <div className="shrink-0 w-44 sm:w-56 md:w-60 aspect-[2/3] rounded-3xl overflow-hidden bg-[#111318] border-2 border-white/10 shadow-2xl shadow-black/80 relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={posterUrl}
                  alt={detail.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 space-y-4 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-[#E50914] text-white text-[11px] font-mono font-black uppercase tracking-wider">
                    Swahili Commentary
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/60 backdrop-blur-md border border-white/10 text-[11px] font-mono text-gray-300">
                    18+
                  </span>
                  {hasAccess && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Access Active</span>
                    </span>
                  )}
                </div>

                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-none">
                  {detail.title}
                </h1>
                {detail.originalTitle && detail.originalTitle !== detail.title && (
                  <p className="text-sm font-mono text-gray-400">
                    Original Title: <span className="text-white">{detail.originalTitle}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-mono text-gray-300">
                  {detail.releaseYear ? (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-gray-400" />
                      <span>{detail.releaseYear}</span>
                    </span>
                  ) : null}
                  {detail.durationMinutes ? (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-gray-400" />
                        <span>{detail.durationMinutes} min</span>
                      </span>
                    </>
                  ) : null}
                  {detail.countries && detail.countries.length > 0 && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5 text-gray-400" />
                        <span>{detail.countries.map((c) => c.name).join(', ')}</span>
                      </span>
                    </>
                  )}
                </div>

                {detail.categories && detail.categories.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.categories.map((cat) => (
                      <Link
                        key={cat.id}
                        href={`/categories/${cat.slug}`}
                        className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-mono text-gray-200 transition-colors"
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                )}

                {detail.description && (
                  <p className="text-sm text-gray-300 leading-relaxed max-w-2xl">
                    {detail.description}
                  </p>
                )}

                {detail.trailerUrl && (
                  <div className="pt-2">
                    <button
                      onClick={() => openTrailer(detail.title, detail.trailerUrl || undefined, detail.slug)}
                      className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-2 backdrop-blur-md transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Watch Trailer</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. DJ Editions & Live Commercial Access Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-6 sm:p-8 rounded-3xl bg-[#111318] border border-[#262932] space-y-6 shadow-2xl">
            {/* DJ Edition Selector */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#D6A84F]" />
                <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  Available Swahili DJ Editions
                </h2>
              </div>

              {editions.length > 0 ? (
                <div className="flex flex-wrap gap-3">
                  {editions.map((ed) => {
                    const isSelected = activeEdition?.id === ed.id;
                    return (
                      <button
                        key={ed.id}
                        type="button"
                        onClick={() => setSelectedEditionId(ed.id)}
                        className={`px-4 py-2.5 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                          isSelected
                            ? 'bg-[#181A21] border-[#D6A84F] text-white shadow-lg shadow-[#D6A84F]/10'
                            : 'bg-[#0C0D12] border-[#262932] text-gray-400 hover:text-white hover:border-white/20'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-full bg-[#D6A84F]/15 border border-[#D6A84F]/30 flex items-center justify-center text-[#D6A84F] font-bold text-xs">
                          {(ed.dj.stageName || 'DJ').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-bold">{ed.dj.stageName}</p>
                          <p className="text-[10px] font-mono text-gray-500">
                            {ed.isDefault ? 'Default Edition' : 'Alternate DJ Dub'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-gray-400 font-mono">
                  Standard release edition (no separate DJ editions listed).
                </p>
              )}
            </div>

            {/* Download feedback banner */}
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

            {/* Commercial Access & Delivery Grid (Decisions A2 + A3) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#262932]">
              {/* Card 1: Offline Download / Purchase (Active in Phase 7) */}
              <div className="p-6 rounded-2xl bg-[#0E1015] border border-[#262932] flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase ${
                        hasAccess
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                      }`}
                    >
                      {hasAccess ? '✓ Access Unlocked' : 'Offline Mobile Download'}
                    </span>
                    <span className="text-[11px] font-mono text-emerald-400">Active Today</span>
                  </div>

                  <h3 className="text-lg font-bold text-white">
                    {hasAccess ? 'Ready for Offline MP4 Download' : 'Unlock & Download Mobile MP4'}
                  </h3>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Download the full Swahili translated MP4 directly from Cloudflare R2 for offline playback on your registered devices.
                  </p>
                </div>

                {isAuthLoading || (isAuthenticated && isLoadingOffers) ? (
                  <div className="py-4 flex items-center gap-2 text-xs font-mono text-gray-400">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#E50914]" />
                    <span>Checking access and live offers...</span>
                  </div>
                ) : !isAuthenticated ? (
                  <div className="space-y-3 pt-2">
                    <div className="p-3.5 rounded-xl bg-[#111318] border border-[#262932] flex items-start gap-2.5 text-xs text-gray-300">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>Sign in to view live TZS pricing, check existing passes, and unlock offline downloads.</span>
                    </div>
                    <Link
                      href={`/login?returnTo=${encodeURIComponent(`/movies/${detail.slug}`)}`}
                      className="w-full py-3.5 px-4 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#E50914]/25"
                    >
                      <span>Sign In to View Pricing</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : hasAccess ? (
                  <div className="space-y-3 pt-2">
                    {accessDecision?.periodEnd && (
                      <p className="text-[11px] font-mono text-emerald-400">
                        Active through {new Date(accessDecision.periodEnd).toLocaleString()}
                      </p>
                    )}
                    <button
                      onClick={handleTriggerDownload}
                      disabled={isDownloading}
                      className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xl shadow-blue-600/25"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {isDownloading
                          ? 'Authorizing R2 Download...'
                          : `DOWNLOAD MOBILE MP4${activeEdition ? ` (${activeEdition.dj.stageName})` : ''}`}
                      </span>
                    </button>
                  </div>
                ) : movieOffers.length > 0 ? (
                  <div className="space-y-3 pt-2">
                    {movieOffers.map((offer) => {
                      const durationLabel = formatOfferDuration(offer.durationValue, offer.durationUnit);
                      return (
                        <div
                          key={offer.id}
                          className="p-4 rounded-xl bg-[#111318] border border-[#262932] space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-white">{offer.name || offer.planName}</p>
                              <p className="text-[11px] font-mono text-gray-400">
                                {durationLabel}
                                {offer.downloadLimit !== null ? ` • Up to ${offer.downloadLimit} downloads` : ''}
                              </p>
                            </div>
                            <p className="text-lg font-black font-mono text-emerald-400">
                              TSh {offer.priceTzs.toLocaleString()}
                            </p>
                          </div>
                          <button
                            onClick={() =>
                              openLipa({
                                offerId: offer.id,
                                contentId: detail.id,
                                itemTitle: detail.title,
                                itemType: 'movie',
                                accessType: 'download',
                                amountTsh: offer.priceTzs,
                                djName: activeEdition?.dj.stageName,
                                durationLabel,
                                itemSlug: detail.slug,
                              })
                            }
                            className="w-full py-3 px-4 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#E50914]/25"
                          >
                            <Download className="w-4 h-4" />
                            <span>BUY &amp; DOWNLOAD • TSh {offer.priceTzs.toLocaleString()}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : lowestCatalogOffer ? (
                  <div className="space-y-3 pt-2">
                    <div className="p-4 rounded-xl bg-[#18150D] border border-[#D6A84F]/40 space-y-2">
                      <p className="text-xs font-bold text-[#D6A84F] flex items-center gap-1.5">
                        <Crown className="w-4 h-4" />
                        <span>Available via VIP Catalog Pass</span>
                      </p>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        No standalone single-title offer is configured for this movie. Unlock it with{' '}
                        <strong className="text-white">{lowestCatalogOffer.name || lowestCatalogOffer.planName}</strong> starting at{' '}
                        <strong className="text-white font-mono">TSh {lowestCatalogOffer.priceTzs.toLocaleString()}</strong>.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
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
                        className="flex-1 py-3 px-4 rounded-xl bg-[#D6A84F] hover:bg-[#b88c3a] text-black font-bold text-xs flex items-center justify-center gap-2"
                      >
                        <Crown className="w-4 h-4" />
                        <span>GET VIP PASS • TSh {lowestCatalogOffer.priceTzs.toLocaleString()}</span>
                      </button>
                      <Link
                        href="/subscriptions"
                        className="py-3 px-4 rounded-xl bg-[#181A21] hover:bg-[#262932] text-gray-200 border border-[#262932] font-mono text-xs font-bold flex items-center justify-center"
                      >
                        Compare Passes
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-[#111318] border border-[#262932] text-xs text-gray-400">
                    No active commercial offer is currently configured for this movie. Please check{' '}
                    <Link href="/subscriptions" className="text-[#D6A84F] underline">VIP Passes</Link> or check back soon.
                  </div>
                )}
              </div>

              {/* Card 2: Online Browser Streaming (Disabled in Phase 7 — Decision A2) */}
              <div className="p-6 rounded-2xl bg-[#0E1015] border border-[#262932] flex flex-col justify-between space-y-5 opacity-90">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase bg-amber-500/15 text-amber-400 border border-amber-500/30 inline-flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5" />
                      <span>Coming Soon (Phase 8)</span>
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-white">Online Browser Streaming</h3>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Instant in-browser cinema streaming is undergoing Phase 8 delivery certification (currently guarded with HTTP 503).
                    Use Offline Mobile MP4 Downloads on the left to watch today.
                  </p>
                </div>

                <div className="space-y-3 pt-2">
                  <button
                    type="button"
                    disabled
                    className="w-full py-3.5 px-4 rounded-xl bg-[#181A21] border border-[#262932] text-gray-500 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <Play className="w-4 h-4" />
                    <span>ONLINE STREAMING • COMING SOON</span>
                  </button>
                  {hasAccess && (
                    <Link
                      href={`/watch/${detail.slug}${activeEdition ? `?dj=${encodeURIComponent(activeEdition.dj.stageName)}` : ''}`}
                      className="block text-center text-[11px] font-mono text-gray-400 hover:text-white underline"
                    >
                      Open Watch &amp; Offline Download Hub →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Related Movies */}
        {relatedMovies.length > 0 && (
          <ContentRail
            title="More Like This"
            subtitle={`Related ${detail.categories?.[0]?.name || 'Movies'} Titles`}
            movies={relatedMovies}
          />
        )}
      </main>

      <TrailerModal />
      <LipaModal />
      <SearchDrawer />
      <CustomerFooter />
    </div>
  );
}
