'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Globe,
  Search,
  CheckCircle2,
  Info,
  ExternalLink,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { staffCatalogApi, type StaffTaxonomiesResponse } from '@/lib/api/staffCatalogApi';

export default function MediaTeamCountriesPage() {
  const [countries, setCountries] = useState<StaffTaxonomiesResponse['countries']>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      try {
        const res = await staffCatalogApi.listTaxonomies();
        if (!cancelled) setCountries(res.countries || []);
      } catch {
        if (!cancelled) setCountries([]);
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

  const filteredCountries = countries.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.code.toLowerCase().includes(searchQuery.toLowerCase()),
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
      <div className="bg-gradient-to-r from-[#111318] via-[#181A21] to-[#111318] p-6 rounded-2xl border border-[#262932] shadow-xl">
        <div className="flex items-center gap-2.5 mb-2">
          <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase">
            Read-Only • Admin-Governed (ARCH-03)
          </span>
          <span className="text-xs text-[#70737C] font-mono">
            {countries.length} Countries in PostgreSQL
          </span>
        </div>
        <h1 className="text-2xl lg:text-3xl font-black text-white tracking-tight">
          Catalog Origin Countries
        </h1>
        <p className="text-[#A6A8B0] text-xs mt-1 max-w-2xl font-sans">
          Canonical production origin countries are managed strictly by Platform Administrators. Select from these live territories when creating movies and series.
        </p>
      </div>

      {/* Admin Authority Advisory */}
      <div className="bg-[#111318] border border-[#262932] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white">
              Origin Country Management Is Admin-Only
            </h3>
            <p className="text-[11px] text-[#A6A8B0] mt-0.5">
              Per ARCH-03, adding, updating, or removing canonical countries requires Platform Administrator privileges.
            </p>
          </div>
        </div>
        <Link
          href="/admin/countries"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181A21] hover:bg-[#262932] text-xs font-mono text-gray-300 hover:text-white border border-[#262932] shrink-0 transition-colors"
        >
          <span>Admin Countries</span>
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
            placeholder="Search by country name or ISO code..."
            className="w-full bg-[#181A21] border border-[#262932] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-[#70737C] focus:outline-none focus:border-blue-500"
          />
        </div>
        <span className="text-xs font-mono text-[#70737C] shrink-0">
          Showing <strong className="text-white">{filteredCountries.length}</strong> countries
        </span>
      </div>

      {isLoading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-gray-400">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
          <span>Loading live countries...</span>
        </div>
      ) : filteredCountries.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#111318] border border-[#262932] text-center space-y-2">
          <Globe className="w-8 h-8 text-gray-600 mx-auto" />
          <p className="text-xs text-gray-400">No countries configured yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredCountries.map((country) => (
            <div
              key={country.id}
              className="p-4 rounded-2xl bg-[#111318] border border-[#262932] flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <span className="text-2xl">{country.flagEmoji || '🌍'}</span>
                <div>
                  <h3 className="text-sm font-bold text-white">{country.name}</h3>
                  <p className="text-[11px] font-mono text-gray-400 uppercase">
                    {country.code} • {country.isActive ? 'Active' : 'Inactive'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(country.name);
                  showToast(`Country "${country.name}" copied.`);
                }}
                className="p-2 rounded-lg bg-[#181A21] hover:bg-[#262932] text-gray-400 hover:text-white"
                title="Copy country name"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
