'use client';

import React from 'react';
import Link from 'next/link';
import { useCustomer } from '@/context/CustomerContext';
import { X, Play, Film, ArrowRight } from 'lucide-react';

export function TrailerModal() {
  const { trailerModal, closeTrailer } = useCustomer();

  if (!trailerModal.isOpen) return null;

  const destinationHref = trailerModal.itemSlug
    ? `/movies/${trailerModal.itemSlug}`
    : '/movies';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-xl animate-billboard-fade">
      {/* Click outside backdrop */}
      <div className="absolute inset-0" onClick={closeTrailer} />

      {/* Modal Container */}
      <div className="relative z-10 w-full max-w-4xl bg-[#111318] border border-[#262932] rounded-3xl overflow-hidden shadow-2xl animate-modal-enter">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#262932] bg-[#0E1015]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#E50914]/20 border border-[#E50914]/40 flex items-center justify-center text-[#E50914]">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-mono text-gray-400 uppercase">Official Preview</p>
              <h3 className="text-sm font-bold text-white truncate max-w-md">
                {trailerModal.title}
              </h3>
            </div>
          </div>
          <button
            onClick={closeTrailer}
            className="p-1.5 rounded-full bg-[#181A21] border border-[#262932] text-gray-400 hover:text-white transition-colors"
            aria-label="Close trailer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Canvas Area */}
        <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
          {trailerModal.videoUrl ? (
            <video
              src={trailerModal.videoUrl}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-950 px-6 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-[#E50914]/15 border border-[#E50914]/40 flex items-center justify-center text-[#E50914]">
                <Play className="w-8 h-8 fill-current translate-x-0.5" />
              </div>
              <p className="text-sm font-semibold text-white/90 tracking-wide">
                {trailerModal.title}
              </p>
              <p className="text-xs text-gray-500 font-mono max-w-md">
                Official video preview has not been uploaded for this title yet. Open the title page to inspect DJ commentary editions and offline download passes.
              </p>
            </div>
          )}
        </div>

        {/* Footer CTA Bar */}
        <div className="px-6 py-4 bg-[#0E1015] border-t border-[#262932] flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs font-mono text-gray-400">
            Sign in to view live TZS pricing and download passes.
          </p>
          <Link
            href={destinationHref}
            onClick={closeTrailer}
            className="px-5 py-2 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-xs shadow-md shadow-[#E50914]/30 transition-transform active:scale-95 inline-flex items-center gap-1.5"
          >
            <span>View Title &amp; Passes</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
