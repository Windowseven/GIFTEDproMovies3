'use client';

import React from 'react';
import Link from 'next/link';
import { CategoryItem } from '@/types/customer';
import { Grid, ArrowRight, Film } from 'lucide-react';

interface CategoryRailProps {
  categories: CategoryItem[];
  isLoading?: boolean;
}

export function CategoryRail({ categories, isLoading = false }: CategoryRailProps) {
  if (!isLoading && categories.length === 0) return null;

  return (
    <section className="rail-cv relative py-6 sm:py-8 space-y-4">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#E50914] font-bold flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Curated Collections</span>
          </p>
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight">
            Movies by Categories
          </h2>
        </div>

        <Link
          href="/categories"
          className="group inline-flex items-center gap-1 text-xs font-mono text-[#B8BCC6] hover:text-white transition-colors"
        >
          <span>All Categories</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </Link>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
          {isLoading
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="h-28 p-4 rounded-2xl bg-[#111318] border border-[#262932] animate-pulse flex flex-col justify-between"
                >
                  <div className="w-8 h-8 rounded-xl bg-white/10" />
                  <div className="space-y-2">
                    <div className="h-3.5 w-24 rounded bg-white/10" />
                    <div className="h-2.5 w-16 rounded bg-white/5" />
                  </div>
                </div>
              ))
            : categories.slice(0, 12).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/categories/${cat.slug}`}
                  className="group relative p-4 rounded-2xl bg-[#111318] border border-[#262932] hover:border-[#E50914]/60 overflow-hidden transition-colors duration-200 shadow-md flex flex-col justify-between h-28"
                >
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(229,9,20,0.12),transparent_65%)] opacity-60 group-hover:opacity-100 transition-opacity pointer-events-none" aria-hidden="true" />

                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-[#181A21] border border-[#262932] flex items-center justify-center text-[#E50914] group-hover:scale-110 transition-transform">
                      <Film className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-mono text-[#B8BCC6] font-semibold">
                      {cat.contentCount && cat.contentCount > 0 ? `${cat.contentCount} titles` : 'Curated'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-white group-hover:text-[#E50914] transition-colors truncate">
                      {cat.name}
                    </h3>
                    <p className="text-xs text-[#B8BCC6] font-mono truncate">
                      Explore Genre →
                    </p>
                  </div>
                </Link>
              ))}
        </div>
      </div>
    </section>
  );
}
