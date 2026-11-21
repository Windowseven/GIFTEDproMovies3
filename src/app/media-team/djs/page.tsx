'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Mic,
  Search,
  CheckCircle2,
  ExternalLink,
  Info,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { staffCatalogApi, type StaffTaxonomiesResponse } from '@/lib/api/staffCatalogApi';

export default function MediaTeamDJsPage() {
  const [djs, setDjs] = useState<StaffTaxonomiesResponse['voiceArtists']>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      try {
        const res = await staffCatalogApi.listTaxonomies();
        if (!cancelled) setDjs(res.voiceArtists || []);
      } catch {
        if (!cancelled) setDjs([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const filteredDjs = djs.filter(
    (dj) =>
      dj.stageName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      dj.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (dj.bio || '').toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-20">
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 flex items-center gap-2 bg-[#181A21] border border-emerald-500/40 text-white px-4 py-3 rounded-xl shadow-2xl text-xs backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-gradient-to-r from-[#111318] via-[#181A21] to-[#111318] p-6 rounded-2xl border border-[#262932] shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-[#D6A84F]/20 text-[#D6A84F] border border-[#D6A84F]/30 uppercase">
              Read-Only • Admin-Approved Roster (ARCH-03)
            </span>
            <span className="text-xs text-[#70737C] font-mono">
              {djs.length} Voice Artists in PostgreSQL
            </span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black text-white tracking-tight">
            DJs &amp; Voice Translators
          </h1>
          <p className="text-[#A6A8B0] text-xs mt-1 max-w-2xl font-sans">
            Voice artists and translators are registered and managed strictly by Platform Administrators. Select from this live roster when attaching movie editions and episodes.
          </p>
        </div>

        <Link
          href="/media-team/movies/new"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B11226] hover:bg-[#8F0D1E] text-white font-semibold text-xs transition-all shadow-md shadow-[#B11226]/20 border border-[#B11226]/40 shrink-0"
        >
          <Mic className="w-3.5 h-3.5" />
          <span>Assign in New Title</span>
        </Link>
      </div>

      {/* Admin Authority Notice */}
      <div className="bg-[#111318] border border-[#262932] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#D6A84F]/10 border border-[#D6A84F]/20 flex items-center justify-center text-[#D6A84F] shrink-0 mt-0.5">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white">
              DJ Onboarding &amp; Licensing Is Admin-Only
            </h3>
            <p className="text-[11px] text-[#A6A8B0] mt-0.5">
              Per ARCH-03, adding or modifying voice artist profiles requires Platform Administrator privileges.
            </p>
          </div>
        </div>
        <Link
          href="/admin/djs"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181A21] hover:bg-[#262932] text-xs font-mono text-gray-300 hover:text-white border border-[#262932] shrink-0 transition-colors"
        >
          <span>Admin DJ Manager</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#D6A84F]" />
        </Link>
      </div>

      {/* Search */}
      <div className="bg-[#111318] border border-[#262932] rounded-2xl p-4 flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#70737C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search DJs by stage name or legal name..."
            className="w-full bg-[#181A21] border border-[#262932] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-[#70737C] focus:outline-none focus:border-white/30"
          />
        </div>
        <span className="text-xs font-mono text-[#70737C] shrink-0">
          Showing <strong className="text-white">{filteredDjs.length}</strong> profiles
        </span>
      </div>

      {isLoading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-gray-400">
          <RefreshCw className="w-4 h-4 animate-spin text-[#D6A84F]" />
          <span>Loading approved voice artists...</span>
        </div>
      ) : filteredDjs.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#111318] border border-[#262932] text-center text-xs text-gray-400">
          No voice artists registered yet. Ask a Platform Administrator to add DJ profiles.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredDjs.map((dj) => (
            <div
              key={dj.id}
              className="p-4 rounded-2xl bg-[#111318] border border-[#262932] flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white border border-white/15"
                      style={{ backgroundColor: dj.colorHex || '#181A21' }}
                    >
                      {dj.stageName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">{dj.stageName}</h3>
                      <p className="text-[11px] font-mono text-gray-400">{dj.name}</p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                      dj.isActive
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-gray-500/15 text-gray-400 border border-gray-500/30'
                    }`}
                  >
                    {dj.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                {dj.bio && <p className="text-xs text-gray-400 leading-relaxed">{dj.bio}</p>}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(dj.stageName);
                  showToast(`DJ "${dj.stageName}" copied.`);
                }}
                className="self-start inline-flex items-center gap-1.5 text-[11px] font-mono text-gray-400 hover:text-white"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Stage Name</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
