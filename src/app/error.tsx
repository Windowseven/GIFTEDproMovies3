'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('Unhandled storefront error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex items-center justify-center px-4 sm:px-6 py-16 font-sans">
      <div
        role="alert"
        className="max-w-lg w-full rounded-3xl bg-[#111318] border border-[#262932] p-8 sm:p-10 text-center space-y-6 shadow-2xl"
      >
        <div className="w-16 h-16 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/35 text-[#E50914] flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#E50914]">
            Temporary Interruption
          </p>
          <h1 className="text-3xl sm:text-4xl font-bebas tracking-wide text-white">
            Something Went Wrong
          </h1>
          <p className="text-sm text-[#A6A8B0] leading-relaxed">
            We hit an unexpected issue while loading this page. Your account, orders, and downloads remain safe.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto min-h-11 px-6 py-3 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto min-h-11 px-6 py-3 rounded-full bg-[#181A21] hover:bg-[#1E2029] border border-[#262932] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Return Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
