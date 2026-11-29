'use client';

import React from 'react';
import Link from 'next/link';
import { CustomerBrandLogo } from './CustomerBrandLogo';
import { Shield, Layers, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function CustomerFooter() {
  const { role } = useAuth();
  const isStaff = role === 'ADMIN' || role === 'MEDIA_TEAM';

  return (
    <footer className="bg-[#050608] border-t border-[#262932] pt-14 pb-10 text-[#B8BCC6] text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Main Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-8 lg:gap-10">
          {/* Brand & Manifesto */}
          <div className="lg:col-span-2 space-y-4">
            <CustomerBrandLogo showSubtitle={true} />
            <p className="text-xs text-[#B8BCC6] max-w-sm leading-relaxed">
              East Africa&apos;s digital cinema platform for Swahili-narrated movies and series.
              Discover curated titles with certified DJ commentary editions and offline mobile MP4 downloads.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111318] border border-[#262932] text-xs font-mono text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                LIPA Mobile Money
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111318] border border-[#262932] text-xs font-mono text-[#D6A84F]">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                VIP Catalog Passes
              </span>
            </div>
          </div>

          {/* Column 1: Discovery */}
          <div className="space-y-3">
            <h2 className="text-white font-bold text-xs uppercase tracking-wider font-mono">
              Discovery
            </h2>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/movies" className="hover:text-white transition-colors">
                  All Movies
                </Link>
              </li>
              <li>
                <Link href="/series" className="hover:text-white transition-colors">
                  TV &amp; Mini-Series
                </Link>
              </li>
              <li>
                <Link href="/categories" className="hover:text-white transition-colors">
                  Browse Categories
                </Link>
              </li>
              <li>
                <Link href="/countries" className="hover:text-white transition-colors">
                  Movies by Country
                </Link>
              </li>
              <li>
                <Link href="/subscriptions" className="text-[#D6A84F] hover:text-[#F59E0B] transition-colors font-medium">
                  VIP Passes &amp; Plans
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: DJ Dubbing */}
          <div className="space-y-3">
            <h2 className="text-white font-bold text-xs uppercase tracking-wider font-mono">
              DJ Dubbing
            </h2>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/djs" className="hover:text-white transition-colors">
                  All DJs &amp; Translators
                </Link>
              </li>
              <li>
                <Link href="/search" className="hover:text-white transition-colors">
                  Search Catalog
                </Link>
              </li>
              <li>
                <Link href="/movies" className="hover:text-white transition-colors">
                  Latest Releases
                </Link>
              </li>
              <li>
                <Link href="/series" className="hover:text-white transition-colors">
                  Swahili Dubbed Series
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Account & Library */}
          <div className="space-y-3">
            <h2 className="text-white font-bold text-xs uppercase tracking-wider font-mono">
              Your Account
            </h2>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/library" className="hover:text-white transition-colors">
                  My Library &amp; Downloads
                </Link>
              </li>
              <li>
                <Link href="/account/orders" className="hover:text-white transition-colors">
                  Orders &amp; Receipts
                </Link>
              </li>
              <li>
                <Link href="/account/devices" className="hover:text-white transition-colors">
                  Registered Devices
                </Link>
              </li>
              <li>
                <Link href="/account/security" className="hover:text-white transition-colors">
                  Security Settings
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Legal & Compliance */}
          <div className="space-y-3">
            <h2 className="text-white font-bold text-xs uppercase tracking-wider font-mono">
              Legal &amp; Privacy
            </h2>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/terms" className="hover:text-white transition-colors">
                  Terms of Service (18+)
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-white transition-colors">
                  Privacy Policy (PDPA)
                </Link>
              </li>
              <li>
                <Link href="/cookies" className="hover:text-white transition-colors">
                  Cookie Notice
                </Link>
              </li>
              <li>
                <Link href="/refunds" className="hover:text-white transition-colors">
                  Refund &amp; Cancellation
                </Link>
              </li>
              <li>
                <Link href="/account-deletion" className="hover:text-white transition-colors">
                  Data Erasure Rights
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white transition-colors">
                  Support &amp; Inquiries
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar: Copyright & Staff-only workspace links */}
        <div className="pt-8 border-t border-[#262932]/70 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#A6A8B0]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>© 2026 GIFTEDproMovies. All rights reserved.</p>
            <span className="hidden md:inline text-[#4E5260]" aria-hidden="true">•</span>
            <span className="text-[#B8BCC6] font-mono text-xs">Strictly 18+ Platform</span>
          </div>

          {isStaff && (
            <div className="flex items-center gap-4 text-xs">
              <span className="text-[#A6A8B0] font-mono text-xs uppercase">Staff Access:</span>
              {role === 'ADMIN' && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 text-gray-200 hover:text-white transition-colors"
                >
                  <Shield className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
                  <span>Admin Control</span>
                </Link>
              )}
              {role === 'ADMIN' && <span className="text-[#4E5260]" aria-hidden="true">•</span>}
              <Link
                href="/media-team"
                className="inline-flex items-center gap-1.5 text-gray-200 hover:text-white transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                <span>Media Team Studio</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
