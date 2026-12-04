'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';
import { TrailerModal } from '@/components/customer/TrailerModal';
import { LipaModal } from '@/components/customer/LipaModal';
import { SearchDrawer } from '@/components/customer/SearchDrawer';
import { useAuth } from '@/context/AuthContext';
import { useCustomer } from '@/context/CustomerContext';
import { commercialApi } from '@/lib/api/commercialApi';
import type { CustomerOfferView } from '@/lib/api/types';
import { formatOfferDuration, selectCatalogOffers } from '@/lib/commercial/checkoutHelpers';
import {
  Crown,
  CheckCircle2,
  ShieldCheck,
  Lock,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  Sparkles,
  Download,
  Smartphone,
  Radio,
} from 'lucide-react';

function describePolicyScope(policyType: CustomerOfferView['catalogPolicyType']): string {
  switch (policyType) {
    case 'ALL_CATALOG':
      return 'Full All-Catalog Access (Movies & Series)';
    case 'CATEGORY_SET':
      return 'Curated Category Collection Access';
    case 'CONTENT_SET':
      return 'Curated Title Bundle Access';
    default:
      return 'Catalog Access Pass';
  }
}

export default function SubscriptionsPage() {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { openLipa } = useCustomer();

  const [offers, setOffers] = useState<CustomerOfferView[]>([]);
  const [isLoadingOffers, setIsLoadingOffers] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let cancelled = false;
    async function loadOffers() {
      setIsLoadingOffers(true);
      setError(null);
      try {
        const res = await commercialApi.listOffers({ targetKind: 'CATALOG' });
        if (!cancelled) {
          setOffers(selectCatalogOffers(res));
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load active VIP passes right now.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingOffers(false);
        }
      }
    }

    void loadOffers();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans selection:bg-[#E50914] selection:text-white">
      <CustomerHeader />

      <main id="main-content" className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-12">
        {/* Banner */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#D6A84F]/15 border border-[#D6A84F]/30 text-[#D6A84F] text-xs font-mono font-bold uppercase">
            <Crown className="w-4 h-4" />
            <span>VIP Cinema Catalog Passes</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight">
            Unlock All DJs. Download Without Limits.
          </h1>

          <p className="text-sm sm:text-base text-gray-400 max-w-2xl mx-auto leading-relaxed">
            Choose an active one-time VIP Catalog Pass powered by Tanzania Mobile Money (M-Pesa, Tigo Pesa, Airtel Money, Halopesa). No automatic recurring billing.
          </p>
        </div>

        {/* Phase 7 Delivery Notice */}
        <div className="max-w-3xl mx-auto p-4 rounded-2xl bg-[#111318] border border-amber-500/30 flex items-start gap-3 text-xs text-gray-300">
          <Radio className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-emerald-400">Offline Mobile MP4 Downloads are 100% live today</strong> via high-speed Cloudflare R2 delivery. Online browser streaming is scheduled for Phase 8 (Coming Soon).
          </p>
        </div>

        {/* Auth Gate (PO Decision A3: Pricing requires authenticated customer session) */}
        {isAuthLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-gray-400">
            <RefreshCw className="w-7 h-7 text-[#E50914] animate-spin" />
            <p className="text-xs font-mono">Checking your session...</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="max-w-xl mx-auto p-8 rounded-3xl bg-[#111318] border border-[#262932] text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-black text-white">Sign In to View Pricing &amp; VIP Passes</h2>
              <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
                Live TZS pricing and active catalog passes are available exclusively to signed-in 18+ registered customers.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/login?returnTo=/subscriptions"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs font-mono inline-flex items-center justify-center gap-2 shadow-lg shadow-[#E50914]/25"
              >
                <span>Sign In to View Pricing</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/register?returnTo=/subscriptions"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#181A21] hover:bg-[#262932] text-gray-300 font-bold text-xs font-mono border border-[#262932] inline-flex items-center justify-center"
              >
                Create 18+ Account
              </Link>
            </div>
          </div>
        ) : isLoadingOffers ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-gray-400">
            <RefreshCw className="w-7 h-7 text-[#D6A84F] animate-spin" />
            <p className="text-xs font-mono">Loading live active catalog offers...</p>
          </div>
        ) : error ? (
          <div className="max-w-xl mx-auto p-6 rounded-2xl bg-red-950/30 border border-red-500/40 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-red-400 mx-auto" />
            <p className="text-sm font-bold text-white">Unable to load active offers</p>
            <p className="text-xs text-red-300">{error}</p>
          </div>
        ) : offers.length === 0 ? (
          <div className="max-w-xl mx-auto p-8 rounded-3xl bg-[#111318] border border-[#262932] text-center space-y-3">
            <Sparkles className="w-8 h-8 text-[#D6A84F] mx-auto" />
            <h2 className="text-lg font-bold text-white">No Active VIP Catalog Passes Right Now</h2>
            <p className="text-xs text-gray-400 leading-relaxed">
              No catalog-wide passes are currently active. You can still browse individual movies and series for available standalone download passes.
            </p>
            <div className="pt-2">
              <Link
                href="/movies"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs"
              >
                <span>Browse Movies</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {offers.map((offer, idx) => {
              const durationLabel = formatOfferDuration(offer.durationValue, offer.durationUnit);
              const isHighlighted =
                offer.catalogPolicyType === 'ALL_CATALOG' &&
                (offer.durationUnit === 'DAY' && offer.durationValue >= 30 || idx === 0 && offers.length === 1);

              return (
                <div
                  key={offer.id}
                  className={`relative rounded-3xl p-6 flex flex-col justify-between space-y-6 transition-all duration-300 shadow-2xl ${
                    isHighlighted
                      ? 'bg-gradient-to-b from-[#1E190E] via-[#111318] to-[#111318] border-2 border-[#D6A84F] shadow-[#D6A84F]/10'
                      : 'bg-[#111318] border border-[#262932] hover:border-white/20'
                  }`}
                >
                  {isHighlighted && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#D6A84F] text-black font-mono font-black text-[11px] uppercase tracking-wider shadow-md">
                      All-Access Pass
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <span className="text-[11px] font-mono text-gray-400 uppercase tracking-wider block">
                        {durationLabel} • {offer.planCode}
                      </span>
                      <h3 className="text-xl font-bold text-white mt-1">{offer.name || offer.planName}</h3>
                    </div>

                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black font-mono text-white">
                          TSh {offer.priceTzs.toLocaleString()}
                        </span>
                        <span className="text-xs font-mono text-gray-500">
                          one-time
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                        {describePolicyScope(offer.catalogPolicyType)}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#262932] space-y-2.5 text-xs">
                      <div className="flex items-center gap-2 text-gray-300">
                        <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          {offer.downloadLimit === null
                            ? 'Unlimited Offline MP4 Downloads'
                            : offer.downloadLimit === 0
                              ? 'Download quota not included'
                              : `Up to ${offer.downloadLimit} Offline MP4 Downloads`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-300">
                        <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          {offer.deviceLimit !== null
                            ? `Up to ${offer.deviceLimit} Registered Device${offer.deviceLimit === 1 ? '' : 's'}`
                            : 'Standard Device Access'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>All Swahili DJ Commentary Editions Included</span>
                      </div>
                      <div className="flex items-center gap-2 text-amber-300/90">
                        <Radio className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Browser Streaming: Coming Soon (Phase 8)</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      openLipa({
                        offerId: offer.id,
                        itemTitle: offer.name || offer.planName,
                        itemType: 'subscription',
                        accessType: 'vip_pass',
                        amountTsh: offer.priceTzs,
                        durationLabel,
                        itemSlug: offer.code,
                      })
                    }
                    className={`w-full py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-transform active:scale-95 ${
                      isHighlighted
                        ? 'bg-gradient-to-r from-[#D6A84F] to-[#F59E0B] text-black shadow-lg shadow-[#D6A84F]/20'
                        : 'bg-[#E50914] hover:bg-[#B11226] text-white shadow-md shadow-[#E50914]/20'
                    }`}
                  >
                    <Crown className="w-4 h-4" />
                    <span>BUY VIA LIPA • TSh {offer.priceTzs.toLocaleString()}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Telco Guarantee Bar */}
        <div className="p-6 rounded-3xl bg-[#111318] border border-[#262932] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-gray-400">
          <div className="flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <span>Instant mobile money checkout. One-time passes with zero automatic debits.</span>
          </div>
          <div className="flex items-center gap-3 text-gray-500">
            <span>Vodacom M-Pesa</span>
            <span>•</span>
            <span>Tigo Pesa</span>
            <span>•</span>
            <span>Airtel Money</span>
            <span>•</span>
            <span>Halopesa</span>
          </div>
        </div>
      </main>

      <TrailerModal />
      <LipaModal />
      <SearchDrawer />
      <CustomerFooter />
    </div>
  );
}
