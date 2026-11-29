'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, AlertCircle, Mail, ArrowRight, RefreshCw } from 'lucide-react';
import { authApi } from '@/lib/api/authApi';

type VerifyState = 'idle' | 'verifying' | 'success' | 'error';

export function VerifyEmailForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';

  const [state, setState] = useState<VerifyState>(token ? 'verifying' : 'idle');
  const [message, setMessage] = useState<string | null>(null);
  const hasAttemptedRef = useRef<string | null>(null);

  // Resend verification state
  const [resendEmail, setResendEmail] = useState('');
  const [isResending, setIsResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    if (hasAttemptedRef.current === token) {
      return;
    }
    hasAttemptedRef.current = token;

    let cancelled = false;
    async function runVerification() {
      try {
        const res = await authApi.verifyEmail(token);
        if (!cancelled) {
          setState('success');
          setMessage(res.message || 'Your email address has been verified. You can now sign in.');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setState('error');
          setMessage(
            err instanceof Error
              ? err.message
              : 'This verification link is invalid or has expired. Please request a new link below.',
          );
        }
      }
    }

    void runVerification();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resendEmail.trim();
    if (!cleanEmail) {
      setResendFeedback({ text: 'Please enter your registered email address.', isError: true });
      return;
    }

    setIsResending(true);
    setResendFeedback(null);
    try {
      const res = await authApi.resendVerification(cleanEmail);
      setResendFeedback({
        text: res.message || 'If the email is registered and unverified, a fresh verification link has been sent.',
        isError: false,
      });
      setResendEmail('');
    } catch (err: unknown) {
      setResendFeedback({
        text: err instanceof Error ? err.message : 'Unable to send verification link right now. Please try again.',
        isError: true,
      });
    } finally {
      setIsResending(false);
    }
  };

  if (state === 'verifying') {
    return (
      <div role="status" aria-live="polite" className="py-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#181A21] border border-[#262932] flex items-center justify-center mx-auto text-[#E50914]">
          <RefreshCw className="w-6 h-6 animate-spin" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-white">Verifying Your Email...</h2>
          <p className="text-xs text-[#B8BCC6]">
            Please wait a moment while we activate your GIFTEDproMovies account.
          </p>
        </div>
      </div>
    );
  }

  if (state === 'success') {
    return (
      <div role="status" aria-live="polite" className="space-y-6 text-center animate-fadeIn py-2">
        <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
          <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold text-white">Email Verified!</h2>
          <p className="text-xs text-[#B8BCC6] leading-relaxed">
            {message || 'Your account is now active. Sign in to view pricing, purchase passes, and download movies.'}
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/login"
            className="w-full min-h-12 py-3 px-4 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-sm tracking-wide transition-all shadow-lg shadow-[#E50914]/25 flex items-center justify-center gap-2"
          >
            <span>Sign In to Your Account</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {state === 'error' && (
        <div role="alert" aria-live="assertive" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold text-rose-100">Verification Failed</p>
            <p className="leading-relaxed">{message}</p>
          </div>
        </div>
      )}

      {state === 'idle' && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#181A21] border border-[#262932] text-xs text-gray-200">
          <Mail className="w-4 h-4 shrink-0 mt-0.5 text-[#D6A84F]" aria-hidden="true" />
          <p className="leading-relaxed">
            Open the verification link sent to your inbox, or enter your registered email below to receive a fresh verification link.
          </p>
        </div>
      )}

      {resendFeedback && (
        <div
          id="verify-email-feedback"
          role={resendFeedback.isError ? 'alert' : 'status'}
          aria-live={resendFeedback.isError ? 'assertive' : 'polite'}
          className={`flex items-start gap-2.5 p-3 rounded-xl text-xs border ${
            resendFeedback.isError
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
          }`}
        >
          {resendFeedback.isError ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <p className="leading-relaxed">{resendFeedback.text}</p>
        </div>
      )}

      <form onSubmit={handleResend} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="resend-email" className="text-xs font-semibold text-gray-200">
            Resend Verification Email
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A6A8B0]">
              <Mail className="w-4 h-4" aria-hidden="true" />
            </div>
            <input
              id="resend-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              disabled={isResending}
              aria-invalid={Boolean(resendFeedback?.isError) || undefined}
              aria-describedby={resendFeedback ? 'verify-email-feedback' : undefined}
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="Enter your registered email"
              className="w-full min-h-11 pl-10 pr-4 py-2.5 bg-[#111318] border border-[#262932] rounded-xl text-sm text-white placeholder-[#8A8E99] focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]/30 transition-all"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isResending}
          className="w-full min-h-12 py-3 px-4 rounded-xl bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-sm tracking-wide transition-all shadow-lg shadow-[#E50914]/25 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
        >
          {isResending ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Sending Link...</span>
            </>
          ) : (
            <>
              <span>Send New Verification Link</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="text-center pt-2 text-xs text-[#B8BCC6]">
        Already verified?{' '}
        <Link href="/login" className="text-white font-semibold hover:text-[#E50914] transition-colors">
          Sign In
        </Link>
      </div>
    </div>
  );
}
