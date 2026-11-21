'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  CheckCircle2,
  Tag,
  ExternalLink,
  Info,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { staffCatalogApi, type StaffTaxonomiesResponse } from '@/lib/api/staffCatalogApi';

export default function MediaTeamCategoriesPage() {
  const [categories, setCategories] = useState<StaffTaxonomiesResponse['categories']>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      try {
        const res = await staffCatalogApi.listTaxonomies();
        if (!cancelled) setCategories(res.categories || []);
      } catch {
        if (!cancelled) setCategories([]);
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

  const handleCopyCategory = (name: string) => {
    navigator.clipboard?.writeText(name);
    showToast(`Category "${name}" copied to clipboard.`);
  };

  const filteredCategories = categories.filter(
    (cat) =>
      cat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (cat.description || '').toLowerCase().includes(searchQuery.toLowerCase()),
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
            <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-[#181A21] text-[#A6A8B0] border border-[#262932] uppercase">
              Read-Only • Admin-Governed (ARCH-03)
            </span>
            <span className="text-xs text-[#70737C] font-mono">
              {categories.length} Categories in PostgreSQL
            </span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black text-white tracking-tight">
            Catalog Categories &amp; Genres
          </h1>
          <p className="text-[#A6A8B0] text-xs mt-1 max-w-2xl font-sans">
            Canonical categories are managed strictly by Platform Administrators. Media operators pick from these live genres when cataloging movies and series.
          </p>
        </div>

        <Link
          href="/media-team/movies/new"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B11226] hover:bg-[#8F0D1E] text-white font-semibold text-xs transition-all shadow-md shadow-[#B11226]/20 border border-[#B11226]/40 shrink-0"
        >
          <Tag className="w-3.5 h-3.5" />
          <span>Pick in New Title</span>
        </Link>
      </div>

      {/* Admin Authority Notice */}
      <div className="bg-[#111318] border border-[#262932] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white">
              Canonical Taxonomy Creation Is Admin-Only
            </h3>
            <p className="text-[11px] text-[#A6A8B0] mt-0.5">
              Per ARCH-03, only Platform Administrators can create, edit, deactivate, or delete canonical categories.
            </p>
          </div>
        </div>
        <Link
          href="/admin/categories"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181A21] hover:bg-[#262932] text-xs font-mono text-gray-300 hover:text-white border border-[#262932] shrink-0 transition-colors"
        >
          <span>Admin Categories</span>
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
            placeholder="Search active categories or descriptions..."
            className="w-full bg-[#181A21] border border-[#262932] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-[#70737C] focus:outline-none focus:border-white/30"
          />
        </div>
        <span className="text-xs font-mono text-[#70737C] shrink-0">
          Showing <strong className="text-white">{filteredCategories.length}</strong> categories
        </span>
      </div>

      {isLoading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-gray-400">
          <RefreshCw className="w-4 h-4 animate-spin text-[#E50914]" />
          <span>Loading live categories...</span>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#111318] border border-[#262932] text-center text-xs text-gray-400">
          No categories found. Ask a Platform Administrator to configure canonical genres.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredCategories.map((cat) => (
            <div
              key={cat.id}
              className="p-4 rounded-2xl bg-[#111318] border border-[#262932] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">{cat.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                      cat.isActive
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-gray-500/15 text-gray-400 border border-gray-500/30'
                    }`}
                  >
                    {cat.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-gray-500">/{cat.slug}</p>
                {cat.description && (
                  <p className="text-xs text-gray-400 leading-relaxed">{cat.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleCopyCategory(cat.name)}
                className="self-start inline-flex items-center gap-1.5 text-[11px] font-mono text-gray-400 hover:text-white"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Name</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
