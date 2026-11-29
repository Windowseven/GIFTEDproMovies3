'use client';

import React, { useState, useEffect, useRef, useId } from 'react';
import { useCustomer } from '@/context/CustomerContext';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { commercialApi } from '@/lib/api/commercialApi';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';
import {
  evaluateOrderPollOutcome,
  resolveMatchingOfferId,
  type OfferCandidate,
} from '@/lib/commercial/checkoutHelpers';
import {
  X,
  CreditCard,
  Phone,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  Film,
  Download,
  Play,
  RotateCw,
  Crown,
  AlertTriangle,
  Lock,
  ExternalLink,
  Info,
} from 'lucide-react';

interface TelcoOption {
  id: string;
  name: string;
  network: string;
  color: string;
  ussdHint: string;
}

const TELCO_OPTIONS: TelcoOption[] = [
  { id: 'mpesa', name: 'M-Pesa', network: 'Vodacom (*150*00#)', color: '#E50914', ussdHint: 'Vodacom M-Pesa push prompt will appear on your phone.' },
  { id: 'tigo', name: 'Tigo Pesa', network: 'Yas (*150*01#)', color: '#0072D7', ussdHint: 'Tigo Pesa PIN prompt will appear on your screen.' },
  { id: 'airtel', name: 'Airtel Money', network: 'Airtel (*150*60#)', color: '#FF0000', ussdHint: 'Airtel Money authorization push will appear on your phone.' },
  { id: 'halopesa', name: 'Halopesa', network: 'Halotel (*150*88#)', color: '#FF8800', ussdHint: 'Halopesa USSD prompt will be sent to your phone.' },
];

export function LipaModal() {
  const { lipaModal, closeLipa, refreshLibrary } = useCustomer();
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  const [selectedTelco, setSelectedTelco] = useState<string>('mpesa');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [waiverAccepted, setWaiverAccepted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Flow step: 'select' | 'push' | 'hosted' | 'success'
  const [step, setStep] = useState<'select' | 'push' | 'hosted' | 'success'>('select');
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [confirmedOrderRef, setConfirmedOrderRef] = useState<string | null>(null);

  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const dialogTitleId = useId();
  const phoneInputId = useId();
  const phoneHintId = useId();

  // Clear polling on unmount or close
  useEffect(() => {
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, []);

  if (!lipaModal.isOpen) return null;

  const handleClose = () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
    }
    setStep('select');
    setErrorMessage(null);
    setWaiverAccepted(false);
    setCheckoutUrl(null);
    closeLipa();
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waiverAccepted) {
      setErrorMessage('You must acknowledge the immediate digital delivery and non-refundable purchase terms.');
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      // 1. Resolve offer: Use explicit offerId if provided, or strictly match active offer by target
      let offerId = lipaModal.offerId ?? null;
      if (!offerId) {
        try {
          const offers = (await commercialApi.listOffers({
            contentId: lipaModal.contentId,
            seasonId: lipaModal.seasonId,
            episodeId: lipaModal.episodeId,
            targetKind: lipaModal.itemType === 'subscription' ? 'CATALOG' : undefined,
          })) as OfferCandidate[];
          offerId = resolveMatchingOfferId(
            {
              offerId: lipaModal.offerId,
              itemType: lipaModal.itemType,
              contentId: lipaModal.contentId,
              seasonId: lipaModal.seasonId,
              episodeId: lipaModal.episodeId,
              amountTsh: lipaModal.amountTsh,
            },
            offers,
          );
        } catch {
          // If offer lookup fails, fail closed below
        }
      }

      if (!offerId) {
        // Fail closed: never substitute an arbitrary unrelated offer
        throw new Error('No active commercial offer is currently configured for this item. Please select a VIP pass from Pricing.');
      }

      // 2. Create Order
      const order = await commercialApi.createOrder(offerId);
      setConfirmedOrderId(order.id);
      setConfirmedOrderRef(order.orderReference ?? order.id);

      // 3. Initiate Checkout
      const checkoutRes = await commercialApi.initiateCheckout(
        order.id,
        phoneNumber,
        typeof window !== 'undefined' ? `${window.location.origin}/library` : undefined,
        typeof window !== 'undefined' ? `${window.location.origin}/movies` : undefined
      );

      if (checkoutRes.paymentMode === 'HOSTED_CHECKOUT' && checkoutRes.checkoutUrl) {
        setCheckoutUrl(checkoutRes.checkoutUrl);
        setStep('hosted');
      } else {
        setStep('push');
        // Poll order status for up to 60 seconds
        let attempts = 0;
        pollingRef.current = setInterval(async () => {
          attempts++;
          let currentStatus: string | null = null;
          try {
            const currentOrder = await commercialApi.getOrder(order.id);
            currentStatus = currentOrder.status;
          } catch {
            // Non-blocking poll attempt
          }

          const outcome = evaluateOrderPollOutcome(currentStatus, attempts, 30);
          if (outcome === 'paid') {
            if (pollingRef.current) clearInterval(pollingRef.current);
            void refreshLibrary();
            setStep('success');
          } else if (outcome === 'terminal_failure') {
            if (pollingRef.current) clearInterval(pollingRef.current);
            setErrorMessage('Payment was declined, expired, or cancelled on your mobile phone. Please retry.');
            setStep('select');
          } else if (outcome === 'timeout') {
            if (pollingRef.current) clearInterval(pollingRef.current);
            // Fail closed on timeout: never falsely report payment confirmation
            setErrorMessage(
              `Payment confirmation is still pending for order ${order.id}. If you approved the prompt on your phone, please check Account > Orders in a moment before retrying.`,
            );
            setStep('select');
          }
        }, 2000);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to initiate mobile money checkout.';
      setErrorMessage(msg);
      setStep('select');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleStartWatching = () => {
    const slug = lipaModal.itemSlug;
    const dj = lipaModal.djName;
    handleClose();
    if (slug) {
      const djParam = dj ? `?dj=${encodeURIComponent(dj)}` : '';
      router.push(`/watch/${slug}${djParam}`);
    } else {
      router.push('/library');
    }
  };

  const handleGoToDownloads = () => {
    handleClose();
    router.push('/library?tab=downloads');
  };

  const currentTelco = TELCO_OPTIONS.find((t) => t.id === selectedTelco) || TELCO_OPTIONS[0];

  return (
    <AccessibleDialog
      isOpen={lipaModal.isOpen}
      onClose={handleClose}
      ariaLabelledBy={dialogTitleId}
      overlayClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-xl animate-billboard-fade"
      panelClassName="relative z-10 w-full sm:max-w-lg bg-[#0E1015] border-t sm:border border-[#262932] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-modal-enter"
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#262932] bg-[#111318]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#E50914]/20 border border-[#E50914]/40 flex items-center justify-center text-[#E50914] shrink-0">
            <CreditCard className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-mono text-[#B8BCC6] uppercase tracking-wider">
              LIPA Instant Mobile Checkout
            </p>
            <h2 id={dialogTitleId} className="text-sm font-bold text-white truncate">
              {lipaModal.accessType === 'stream' ? 'Streaming Access' : lipaModal.accessType === 'download' ? 'Offline Download License' : 'VIP Pass'}
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close LIPA checkout dialog"
          className="min-h-11 min-w-11 flex items-center justify-center rounded-full bg-[#181A21] border border-[#262932] text-[#B8BCC6] hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Content Body */}
      <div className="p-5 sm:p-6 space-y-5 max-h-[85vh] overflow-y-auto">
        {/* Unauthenticated Block: Strict 18+ Customer Account Enforcement */}
        {!isAuthenticated && (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
              <Lock className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">Sign In Required to Purchase</h3>
              <p className="text-xs text-[#B8BCC6] max-w-sm mx-auto leading-relaxed">
                All cinema passes and offline download licenses must belong to a verified 18+ customer account. Guest checkout is not permitted under V1 terms.
              </p>
            </div>
            <div className="pt-2 flex flex-col gap-2.5">
              <Link
                href="/login"
                onClick={handleClose}
                className="w-full min-h-11 py-3 px-4 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white font-mono font-bold text-xs flex items-center justify-center gap-2"
              >
                <span>Sign In to Continue</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/register"
                onClick={handleClose}
                className="w-full min-h-11 py-3 px-4 rounded-xl bg-[#181A21] hover:bg-[#262932] text-gray-200 font-mono text-xs border border-[#262932] flex items-center justify-center"
              >
                Create 18+ Customer Account
              </Link>
            </div>
          </div>
        )}

        {/* Authenticated Flow */}
        {isAuthenticated && step === 'select' && (
          <>
            {errorMessage && (
              <div
                role="alert"
                aria-live="assertive"
                className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Order Summary Pill */}
            <div className="p-4 rounded-2xl bg-[#111318] border border-[#262932] space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono uppercase text-[#B8BCC6] block">
                    Target Selection
                  </span>
                  <h3 className="text-sm font-bold text-white">{lipaModal.itemTitle}</h3>
                  {lipaModal.djName && (
                    <p className="text-xs text-[#D6A84F] font-mono mt-0.5">
                      Commentary: {lipaModal.djName}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono uppercase text-[#B8BCC6] block">
                    Amount Due
                  </span>
                  <p className="text-lg font-black text-emerald-400 font-mono">
                    TSh {lipaModal.amountTsh.toLocaleString()}
                  </p>
                  <span className="text-xs font-mono text-[#A6A8B0]">All-Inclusive</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs font-mono text-[#B8BCC6] pt-2 border-t border-[#262932]">
                <span className="inline-flex items-center gap-1.5 text-amber-400 text-xs">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>One-Time Access • No Auto-Renewal</span>
                </span>
                <span className="text-xs text-[#B8BCC6]">
                  {lipaModal.durationLabel || 'Standard Access'}
                </span>
              </div>
            </div>

            {/* Mobile Money Provider Selection */}
            <fieldset className="space-y-2">
              <legend className="text-xs font-mono text-[#B8BCC6] uppercase tracking-wider block">
                Select Mobile Money Provider
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                {TELCO_OPTIONS.map((telco) => {
                  const isSelected = selectedTelco === telco.id;
                  return (
                    <button
                      key={telco.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedTelco(telco.id)}
                      className={`min-h-14 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#181A21] border-[#E50914] shadow-lg shadow-[#E50914]/10'
                          : 'bg-[#111318] border-[#262932] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">{telco.name}</span>
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: telco.color }}
                          aria-hidden="true"
                        />
                      </div>
                      <span className="text-xs text-[#B8BCC6] font-mono block mt-0.5 truncate">
                        {telco.network}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Phone Input Form & Waiver */}
            <form onSubmit={handlePay} className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <label
                  htmlFor={phoneInputId}
                  className="text-xs font-mono text-[#B8BCC6] uppercase tracking-wider block"
                >
                  {currentTelco.name} Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#A6A8B0] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id={phoneInputId}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    aria-describedby={phoneHintId}
                    aria-invalid={Boolean(errorMessage)}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="07XX XXX XXX"
                    required
                    className="w-full min-h-12 bg-[#111318] border border-[#262932] focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914] rounded-xl py-3 pl-10 pr-4 text-white text-sm font-mono placeholder:text-[#8A8E99] transition-all"
                  />
                </div>
                <p id={phoneHintId} className="text-xs text-[#B8BCC6] font-mono">
                  {currentTelco.ussdHint}
                </p>
              </div>

              {/* Pre-purchase Digital Delivery Waiver (ADR-026) */}
              <div className="p-3.5 rounded-xl bg-[#111318] border border-[#262932] space-y-2">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    required
                    checked={waiverAccepted}
                    onChange={(e) => setWaiverAccepted(e.target.checked)}
                    className="mt-0.5 w-5 h-5 rounded border-gray-600 bg-neutral-900 text-[#E50914] focus:ring-[#E50914] shrink-0"
                  />
                  <span className="text-xs text-gray-200 leading-snug">
                    I acknowledge immediate digital delivery upon payment confirmation. All sales of digital passes and licenses are final and non-refundable. Interrupted downloads include a 24-hour technical retry grace.
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isProcessing || !waiverAccepted}
                className="w-full min-h-12 py-3.5 px-4 rounded-xl bg-[#E50914] hover:bg-[#B11226] disabled:bg-gray-800 disabled:text-gray-400 text-white font-bold text-sm flex items-center justify-center gap-2 transition-transform shadow-lg shadow-[#E50914]/25 active:scale-98 font-mono cursor-pointer disabled:cursor-not-allowed"
              >
                <span>{isProcessing ? 'Initiating Mobile Push...' : `LIPA TSh ${lipaModal.amountTsh.toLocaleString()}`}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </>
        )}

          {/* Step: USSD Push Notification */}
          {isAuthenticated && step === 'push' && (
            <div role="status" aria-live="polite" className="py-8 text-center space-y-5">
              <div className="relative w-16 h-16 mx-auto">
                <div className="w-16 h-16 rounded-full bg-[#E50914]/15 border-2 border-[#E50914] border-t-transparent animate-spin" aria-hidden="true" />
                <Phone className="w-6 h-6 text-[#E50914] absolute inset-0 m-auto" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  Check Your Phone ({phoneNumber})
                </h3>
                <p className="text-xs text-[#B8BCC6] max-w-xs mx-auto">
                  A USSD payment prompt from <span className="text-white font-semibold">{currentTelco.name}</span> has been sent. Enter your Mobile Money PIN on your phone to complete payment.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#181A21] border border-[#262932] text-xs font-mono text-[#B8BCC6]">
                <RotateCw className="w-3.5 h-3.5 animate-spin text-emerald-400" aria-hidden="true" />
                <span>Awaiting Payment Gateway Confirmation...</span>
              </div>
            </div>
          )}

          {/* Step: Hosted Checkout Redirection */}
          {isAuthenticated && step === 'hosted' && (
            <div role="status" aria-live="polite" className="py-8 text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                <ExternalLink className="w-8 h-8" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Complete in Secure Payment Gateway</h3>
                <p className="text-xs text-[#B8BCC6] max-w-sm mx-auto">
                  Your order has been registered. Click below to complete your Mobile Money payment via the official payment gateway.
                </p>
              </div>
              {checkoutUrl && (
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full min-h-12 py-3.5 px-4 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white font-bold text-sm font-mono"
                >
                  <span>Open Secure Gateway</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {/* Step: Payment Confirmed */}
          {isAuthenticated && step === 'success' && (
            <div role="status" aria-live="polite" className="py-6 text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 mx-auto">
                <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-bold text-white">Payment Confirmed!</h3>
                <p className="text-xs text-[#B8BCC6]">
                  Your digital access to <span className="text-white font-semibold">{lipaModal.itemTitle}</span> has been unlocked in your library.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#111318] border border-[#262932] text-left text-xs font-mono space-y-1.5">
                <div className="flex justify-between text-gray-400">
                  <span>Order Reference:</span>
                  <span className="text-white font-bold">{confirmedOrderRef || 'ORD-VERIFIED'}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Provider:</span>
                  <span className="text-white">{currentTelco.name}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Gross Amount:</span>
                  <span className="text-emerald-400 font-bold">TSh {lipaModal.amountTsh.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Pass Nature:</span>
                  <span className="text-amber-400">One-Time Access (No Auto-Renewal)</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                {lipaModal.accessType === 'download' ? (
                  <button
                    onClick={handleGoToDownloads}
                    className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-blue-600/20"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>View Downloads in Library</span>
                  </button>
                ) : lipaModal.accessType === 'vip_pass' ? (
                  <button
                    onClick={() => {
                      handleClose();
                      router.push('/movies');
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#D6A84F] hover:bg-[#b88c3a] text-black font-bold text-xs flex items-center justify-center gap-2 shadow-md"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>Explore VIP Catalog</span>
                  </button>
                ) : (
                  <button
                    onClick={handleStartWatching}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-[#E50914]/20"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Start Watching Now</span>
                  </button>
                )}
                <Link
                  href="/library"
                  onClick={handleClose}
                  className="py-3 px-4 rounded-xl bg-[#181A21] hover:bg-[#262932] text-gray-300 font-semibold text-xs border border-[#262932] flex items-center justify-center"
                >
                  <span>My Passes</span>
                </Link>
              </div>
            </div>
          )}

          {/* Security & Trust Footer */}
          <div className="pt-2 border-t border-[#262932] flex items-center justify-center gap-2 text-xs font-mono text-[#B8BCC6]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            <span>256-Bit Encrypted Mobile Money Gateway (Tanzania Telcos)</span>
          </div>
        </div>
    </AccessibleDialog>
  );
}
