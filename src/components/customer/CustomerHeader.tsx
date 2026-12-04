'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Search,
  Menu,
  X,
  Crown,
  Film,
  Shield,
  Layers,
  User,
  ArrowRight,
  LogOut,
  ChevronDown,
  Receipt,
  Smartphone,
  KeyRound,
} from 'lucide-react';
import { CustomerBrandLogo } from './CustomerBrandLogo';
import { useCustomer } from '@/context/CustomerContext';
import { useAuth } from '@/context/AuthContext';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';

const NotificationBell = dynamic(
  () => import('@/components/notifications/NotificationBell').then((m) => m.NotificationBell),
  { ssr: false },
);

export function CustomerHeader() {
  const pathname = usePathname();
  const { isAuthenticated, profile, openSearch } = useCustomer();
  const { user, role, logout } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let lastScrolled = false;
    const handleScroll = () => {
      const next = window.scrollY > 20;
      if (next !== lastScrolled) {
        lastScrolled = next;
        setIsScrolled(next);
      }
    };
    const rafId = window.requestAnimationFrame(handleScroll);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Close profile menu on outside click/tap or Escape (fixes touchscreen stuck menu)
  useEffect(() => {
    if (!showProfileMenu) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        profileMenuRef.current &&
        event.target instanceof Node &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setShowProfileMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowProfileMenu(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showProfileMenu]);

  const isStaff = role === 'ADMIN' || role === 'MEDIA_TEAM';

  const navLinks = [
    { href: '/', label: 'Home' },
    { href: '/movies', label: 'Movies' },
    { href: '/series', label: 'Series' },
    { href: '/categories', label: 'Categories' },
    { href: '/djs', label: 'DJs & Translators' },
    { href: '/subscriptions', label: 'VIP Passes', highlight: true },
  ];

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-200 ${
          isScrolled
            ? 'bg-[#08090C]/95 border-b border-[#262932]/80 shadow-xl py-3'
            : 'bg-gradient-to-b from-[#08090C]/95 via-[#08090C]/50 to-transparent py-4 sm:py-5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Brand Logo & Desktop Nav */}
          <div className="flex items-center gap-8 lg:gap-10">
            <CustomerBrandLogo showSubtitle={false} />

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`relative py-1 transition-colors duration-200 ${
                      isActive
                        ? 'text-white font-semibold'
                        : 'text-[#A6A8B0] hover:text-white'
                    } ${link.highlight ? 'text-[#D6A84F] hover:text-[#F59E0B]' : ''}`}
                  >
                    {link.label}
                    {isActive && (
                      <span className="absolute bottom-0 left-0 w-full h-0.5 bg-[#E50914] rounded-full" />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: Search, Library, Auth & Mobile Menu Button */}
          <div className="flex items-center gap-2.5 sm:gap-4">
            {/* Search Trigger (⌘K) */}
            <button
              type="button"
              onClick={openSearch}
              className="min-h-11 min-w-11 flex items-center justify-center sm:justify-start gap-2 sm:gap-3 px-3 sm:px-4 py-2 rounded-full bg-[#111318]/80 hover:bg-[#181A21] border border-[#262932] text-[#B8BCC6] hover:text-white transition-all text-xs active:scale-95 cursor-pointer"
              aria-label="Search movies, series, and DJs"
            >
              <Search className="w-4 h-4 text-[#B8BCC6]" aria-hidden="true" />
              <span className="hidden sm:inline font-sans text-xs">Search titles, DJs...</span>
              <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#181A21] border border-[#262932] text-[11px] font-mono text-[#B8BCC6]">
                ⌘K
              </kbd>
            </button>

            {/* My Library Button (Visible on tablet & desktop) */}
            <Link
              href="/library"
              className={`hidden sm:flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-all ${
                pathname === '/library'
                  ? 'bg-white text-[#08090C] border-white'
                  : 'bg-[#111318] text-white border-[#262932] hover:border-white/30'
              }`}
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Library</span>
            </Link>

            {/* Notification Bell (for authenticated customers) */}
            {isAuthenticated && <NotificationBell />}

            {/* Guest vs Authenticated Mode Dropdown / Button */}
            <div className="relative" ref={profileMenuRef}>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => setShowProfileMenu((prev) => !prev)}
                  aria-expanded={showProfileMenu}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className="min-h-11 flex items-center gap-2 px-2 sm:pr-3 rounded-full bg-[#181A21] border border-[#262932] hover:border-[#D6A84F]/50 transition-all text-xs cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#E50914] to-[#D6A84F] flex items-center justify-center font-bold text-white text-xs shadow-sm">
                    {profile.fullName.charAt(0)}
                  </div>
                  <span className="hidden md:inline font-medium text-white text-xs max-w-[100px] truncate">
                    {profile.fullName.split(' ')[0]}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#B8BCC6] hidden sm:inline" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  href={pathname === '/' ? '/login' : `/login?returnTo=${encodeURIComponent(pathname)}`}
                  className="min-h-11 flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E50914] hover:bg-[#B11226] text-white text-xs font-bold transition-all shadow-md shadow-[#E50914]/20 active:scale-95"
                >
                  <User className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign In</span>
                </Link>
              )}

              {/* Profile Menu Popup */}
              {showProfileMenu && isAuthenticated && (
                <div
                  role="menu"
                  aria-label="Account options"
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#111318] border border-[#262932] p-2 shadow-2xl z-50 animate-modal-enter"
                >
                  <div className="p-2 border-b border-[#262932] mb-1">
                    <p className="text-xs font-bold text-white truncate">{user?.displayName || profile.fullName}</p>
                    <p className="text-[11px] text-gray-400 truncate">{user?.email || profile.email}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D6A84F]/15 border border-[#D6A84F]/30 text-[11px] font-mono text-[#D6A84F] font-bold">
                        <Crown className="w-3 h-3" />
                        <span>{user?.vipTier || profile.vipTierName}</span>
                      </span>
                      {role !== 'CUSTOMER' && (
                        <span className="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-[#E50914]/20 border border-[#E50914]/30 text-[#E50914]">
                          {role}
                        </span>
                      )}
                    </div>
                  </div>

                  <Link
                    href="/library"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs text-gray-300 hover:text-white hover:bg-[#181A21] rounded-xl transition-colors"
                  >
                    <Film className="w-4 h-4 text-gray-400" />
                    <span>My Library &amp; Passes</span>
                  </Link>

                  <Link
                    href="/account/orders"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs text-gray-300 hover:text-white hover:bg-[#181A21] rounded-xl transition-colors"
                  >
                    <Receipt className="w-4 h-4 text-gray-400" />
                    <span>Orders &amp; Receipts</span>
                  </Link>

                  <Link
                    href="/subscriptions"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs text-[#D6A84F] hover:bg-[#181A21] rounded-xl transition-colors"
                  >
                    <Crown className="w-4 h-4" />
                    <span>VIP Passes &amp; Perks</span>
                  </Link>

                  <Link
                    href="/account/devices"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs text-gray-300 hover:text-white hover:bg-[#181A21] rounded-xl transition-colors"
                  >
                    <Smartphone className="w-4 h-4 text-gray-400" />
                    <span>Registered Devices</span>
                  </Link>

                  <Link
                    href="/account/security"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs text-gray-300 hover:text-white hover:bg-[#181A21] rounded-xl transition-colors"
                  >
                    <KeyRound className="w-4 h-4 text-gray-400" />
                    <span>Security &amp; Password</span>
                  </Link>

                  {(role === 'ADMIN' || role === 'MEDIA_TEAM') && (
                    <>
                      <div className="border-t border-[#262932] my-1" />
                      <div className="px-3 py-1 text-[11px] font-mono text-gray-500 uppercase">
                        Staff Workspace
                      </div>
                      {role === 'ADMIN' && (
                        <Link
                          href="/admin"
                          onClick={() => setShowProfileMenu(false)}
                          className="flex items-center gap-2.5 px-3 py-1.5 text-xs text-gray-400 hover:text-white hover:bg-[#181A21] rounded-xl transition-colors"
                        >
                          <Shield className="w-3.5 h-3.5 text-[#E50914]" />
                          <span>Admin Control</span>
                        </Link>
                      )}
                      <Link
                        href="/media-team"
                        onClick={() => setShowProfileMenu(false)}
                        className="flex items-center gap-2.5 px-3 py-1.5 text-xs text-gray-400 hover:text-white hover:bg-[#181A21] rounded-xl transition-colors"
                      >
                        <Layers className="w-3.5 h-3.5 text-blue-400" />
                        <span>Media Team Studio</span>
                      </Link>
                    </>
                  )}

                  <div className="border-t border-[#262932] my-1" />

                  <button
                    onClick={() => {
                      logout();
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden min-h-11 min-w-11 flex items-center justify-center rounded-xl bg-[#111318] border border-[#262932] text-gray-200 hover:text-white cursor-pointer"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation (Accessible right-side slide-in drawer) */}
      <AccessibleDialog
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        ariaLabel="Mobile navigation menu"
        overlayClassName="fixed inset-0 z-50 md:hidden bg-black/80"
        panelClassName="absolute top-0 right-0 bottom-0 w-4/5 max-w-sm bg-[#0E1015] border-l border-[#262932] p-6 flex flex-col justify-between overflow-y-auto animate-drawer-right"
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#262932]">
            <CustomerBrandLogo />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="min-h-11 min-w-11 flex items-center justify-center rounded-xl bg-[#181A21] border border-[#262932] text-[#B8BCC6] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Guest / User Status in Drawer */}
          <div className="p-3.5 rounded-2xl bg-[#111318] border border-[#262932]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#E50914] to-[#D6A84F] flex items-center justify-center font-bold text-white text-xs shrink-0">
                  {isAuthenticated ? (user?.displayName || profile.fullName).charAt(0) : 'G'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {isAuthenticated ? (user?.displayName || profile.fullName) : 'Guest Explorer'}
                  </p>
                  <p className="text-xs text-[#B8BCC6] truncate">
                    {isAuthenticated ? (user?.vipTier || profile.vipTierName) : 'Sign in for pricing & passes'}
                  </p>
                </div>
              </div>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-11 px-3 text-xs font-bold text-rose-400 hover:underline shrink-0 cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <Link
                  href={pathname === '/' ? '/login' : `/login?returnTo=${encodeURIComponent(pathname)}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 px-3 inline-flex items-center text-xs font-bold text-[#E50914] hover:underline shrink-0"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>

          {/* Mobile Navigation Links */}
          <nav aria-label="Primary mobile navigation" className="space-y-1">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`min-h-11 flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E50914] text-white font-bold'
                      : 'text-gray-200 hover:bg-[#181A21] hover:text-white'
                  }`}
                >
                  <span>{link.label}</span>
                  <ArrowRight className="w-4 h-4 opacity-60" aria-hidden="true" />
                </Link>
              );
            })}
            <Link
              href="/library"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-11 flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium text-gray-200 hover:bg-[#181A21] hover:text-white"
            >
              <span>My Library</span>
              <Film className="w-4 h-4 opacity-60" aria-hidden="true" />
            </Link>
            {isAuthenticated && (
              <>
                <Link
                  href="/account/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium text-gray-200 hover:bg-[#181A21] hover:text-white"
                >
                  <span>Orders &amp; Receipts</span>
                  <Receipt className="w-4 h-4 opacity-60" aria-hidden="true" />
                </Link>
                <Link
                  href="/account/devices"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium text-gray-200 hover:bg-[#181A21] hover:text-white"
                >
                  <span>Registered Devices</span>
                  <Smartphone className="w-4 h-4 opacity-60" aria-hidden="true" />
                </Link>
                <Link
                  href="/account/security"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium text-gray-200 hover:bg-[#181A21] hover:text-white"
                >
                  <span>Account Security</span>
                  <KeyRound className="w-4 h-4 opacity-60" aria-hidden="true" />
                </Link>
              </>
            )}
          </nav>

          {/* Staff Switcher — strictly visible to authenticated staff/admin only */}
          {isStaff && (
            <div className="pt-4 border-t border-[#262932] space-y-2">
              <p className="text-xs font-mono text-[#B8BCC6] uppercase tracking-wider">
                Staff Workspace
              </p>
              <div className="grid grid-cols-2 gap-2">
                {role === 'ADMIN' && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-11 p-2.5 rounded-xl bg-[#111318] border border-[#262932] text-xs text-gray-200 hover:text-white flex items-center justify-center gap-1.5"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
                    <span>Admin</span>
                  </Link>
                )}
                <Link
                  href="/media-team"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 p-2.5 rounded-xl bg-[#111318] border border-[#262932] text-xs text-gray-200 hover:text-white flex items-center justify-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                  <span>Media Studio</span>
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="pt-6 text-center text-xs text-[#B8BCC6]">
          <p>GIFTEDproMovies © 2026</p>
          <p className="text-xs pt-1 text-[#A6A8B0]">Swahili Dubbing &amp; Global Cinema</p>
        </div>
      </AccessibleDialog>
    </>
  );
}
