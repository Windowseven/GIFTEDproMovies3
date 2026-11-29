import Link from 'next/link';
import { Film, Home, Search } from 'lucide-react';
import { CustomerHeader } from '@/components/customer/CustomerHeader';
import { CustomerFooter } from '@/components/customer/CustomerFooter';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F5F5] flex flex-col font-sans">
      <CustomerHeader />
      <main
        id="main-content"
        className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 pt-28 pb-20"
      >
        <div className="max-w-lg w-full rounded-3xl bg-[#111318] border border-[#262932] p-8 sm:p-10 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/35 text-[#E50914] flex items-center justify-center mx-auto">
            <Film className="w-8 h-8" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#D6A84F]">
              Error 404 • Scene Not Found
            </p>
            <h1 className="text-3xl sm:text-4xl font-bebas tracking-wide text-white">
              This Page Could Not Be Found
            </h1>
            <p className="text-sm text-[#A6A8B0] leading-relaxed">
              The movie, series, or page you requested may have moved or is no longer published in the catalog.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="w-full sm:w-auto min-h-11 px-6 py-3 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
            <Link
              href="/movies"
              className="w-full sm:w-auto min-h-11 px-6 py-3 rounded-full bg-[#181A21] hover:bg-[#1E2029] border border-[#262932] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Browse Catalog</span>
            </Link>
          </div>
        </div>
      </main>
      <CustomerFooter />
    </div>
  );
}
