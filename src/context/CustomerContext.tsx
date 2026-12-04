'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  CustomerProfile,
  CustomerEntitlement,
  ContinueWatchingItem,
} from '@/types/customer';
import type { CustomerLibraryResponse } from '@/lib/api/types';
import { commercialApi } from '@/lib/api/commercialApi';
import { useAuth } from '@/context/AuthContext';

export interface LipaTarget {
  isOpen: boolean;
  itemTitle: string;
  itemType: 'movie' | 'series' | 'subscription';
  accessType: 'stream' | 'download' | 'vip_pass';
  amountTsh: number;
  djName?: string;
  durationLabel?: string;
  itemSlug?: string;
  contentId?: string;
  seasonId?: string;
  episodeId?: string;
  offerId?: string;
}

export interface TrailerTarget {
  isOpen: boolean;
  title: string;
  videoUrl?: string;
  itemSlug?: string;
}

const GUEST_PROFILE: CustomerProfile = {
  id: '',
  fullName: 'Guest',
  email: '',
  phoneMasked: '',
  avatarUrl: '',
  vipTierName: 'Guest',
  vipExpiresAt: '',
  isVip: false,
};

interface CustomerContextType {
  isAuthenticated: boolean;
  toggleAuth: () => void;
  profile: CustomerProfile;
  library: CustomerLibraryResponse | null;
  refreshLibrary: () => Promise<void>;
  entitlements: CustomerEntitlement[];
  continueWatching: ContinueWatchingItem[];
  isSearchOpen: boolean;
  openSearch: () => void;
  closeSearch: () => void;
  trailerModal: TrailerTarget;
  openTrailer: (title: string, videoUrl?: string, itemSlug?: string) => void;
  closeTrailer: () => void;
  lipaModal: LipaTarget;
  openLipa: (target: Omit<LipaTarget, 'isOpen'>) => void;
  closeLipa: () => void;
  lastPurchaseSuccess: boolean;
  resetPurchaseState: () => void;
}

const CustomerContext = createContext<CustomerContextType | undefined>(undefined);

export function CustomerProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const [library, setLibrary] = useState<CustomerLibraryResponse | null>(null);
  const [entitlements, setEntitlements] = useState<CustomerEntitlement[]>([]);
  const [continueWatching] = useState<ContinueWatchingItem[]>([]);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [lastPurchaseSuccess, setLastPurchaseSuccess] = useState<boolean>(false);

  const [trailerModal, setTrailerModal] = useState<TrailerTarget>({
    isOpen: false,
    title: '',
  });

  const [lipaModal, setLipaModal] = useState<LipaTarget>({
    isOpen: false,
    itemTitle: '',
    itemType: 'movie',
    accessType: 'download',
    amountTsh: 0,
  });

  const refreshLibrary = useCallback(async () => {
    if (!auth.user) {
      return;
    }

    try {
      const lib = await commercialApi.getMyLibrary();
      setLibrary(lib);

      const mapped: CustomerEntitlement[] = (lib.exactEntitlements || []).map((e) => ({
        id: e.id,
        itemTitle: e.targetKind === 'CATALOG' ? 'VIP Catalog Pass' : `${e.targetKind} Access Pass`,
        itemSlug:
          e.targetMovieContentId ||
          e.targetSeriesContentId ||
          e.targetSeasonId ||
          e.targetEpisodeId ||
          'pass',
        itemType:
          e.targetKind === 'CATALOG'
            ? 'subscription'
            : e.targetKind === 'MOVIE'
              ? 'movie'
              : 'series',
        accessType: e.targetKind === 'CATALOG' ? 'vip_pass' : 'download',
        expiresAt: new Date(e.expiresAt).toLocaleDateString(),
        isActive: e.status === 'ACTIVE',
        orderNumber: `ENT-${e.id.slice(0, 6).toUpperCase()}`,
        amountTsh: 0,
      }));
      setEntitlements(mapped);
    } catch {
      setLibrary(null);
      setEntitlements([]);
    }
  }, [auth.user]);

  useEffect(() => {
    if (!auth.user) {
      return;
    }
    let cancelled = false;
    async function syncLibrary() {
      try {
        const lib = await commercialApi.getMyLibrary();
        if (cancelled) return;
        setLibrary(lib);
        const mapped: CustomerEntitlement[] = (lib.exactEntitlements || []).map((e) => ({
          id: e.id,
          itemTitle: e.targetKind === 'CATALOG' ? 'VIP Catalog Pass' : `${e.targetKind} Access Pass`,
          itemSlug:
            e.targetMovieContentId ||
            e.targetSeriesContentId ||
            e.targetSeasonId ||
            e.targetEpisodeId ||
            'pass',
          itemType:
            e.targetKind === 'CATALOG'
              ? 'subscription'
              : e.targetKind === 'MOVIE'
                ? 'movie'
                : 'series',
          accessType: e.targetKind === 'CATALOG' ? 'vip_pass' : 'download',
          expiresAt: new Date(e.expiresAt).toLocaleDateString(),
          isActive: e.status === 'ACTIVE',
          orderNumber: `ENT-${e.id.slice(0, 6).toUpperCase()}`,
          amountTsh: 0,
        }));
        setEntitlements(mapped);
      } catch {
        if (!cancelled) {
          setLibrary(null);
          setEntitlements([]);
        }
      }
    }
    void syncLibrary();
    return () => {
      cancelled = true;
    };
  }, [auth.user]);

  const effectiveLibrary = auth.user ? library : null;
  const effectiveEntitlements = useMemo(
    () => (auth.user ? entitlements : []),
    [auth.user, entitlements],
  );

  const profile = useMemo<CustomerProfile>(() => {
    if (!auth.user) {
      return GUEST_PROFILE;
    }
    const latestCatalogGrant = (effectiveLibrary?.catalogGrants || []).find(
      (g) => g.status === 'ACTIVE',
    );
    const hasVip = Boolean(effectiveLibrary?.hasActiveCatalogAccess);
    return {
      id: auth.user.id,
      fullName: auth.user.displayName,
      email: auth.user.email,
      phoneMasked: '',
      avatarUrl: auth.user.avatarUrl || '',
      vipTierName: hasVip ? 'VIP Catalog Pass' : auth.user.vipTier || 'Standard Customer',
      vipExpiresAt: latestCatalogGrant?.validUntil || '',
      isVip: hasVip,
    };
  }, [auth.user, effectiveLibrary]);

  const isAuthenticated = auth.isAuthenticated;
  const authLogout = auth.logout;

  const toggleAuth = useCallback(() => {
    if (isAuthenticated) {
      void authLogout();
    } else if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }, [isAuthenticated, authLogout]);

  const openSearch = useCallback(() => setIsSearchOpen(true), []);
  const closeSearch = useCallback(() => setIsSearchOpen(false), []);

  const openTrailer = useCallback((title: string, videoUrl?: string, itemSlug?: string) => {
    setTrailerModal({
      isOpen: true,
      title,
      videoUrl: videoUrl || undefined,
      itemSlug: itemSlug || undefined,
    });
  }, []);

  const closeTrailer = useCallback(() => {
    setTrailerModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const openLipa = useCallback((target: Omit<LipaTarget, 'isOpen'>) => {
    setLastPurchaseSuccess(false);
    setLipaModal({
      isOpen: true,
      ...target,
    });
  }, []);

  const closeLipa = useCallback(() => {
    setLipaModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const resetPurchaseState = useCallback(() => {
    setLastPurchaseSuccess(false);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setTrailerModal((prev) => ({ ...prev, isOpen: false }));
        setLipaModal((prev) => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const contextValue = useMemo<CustomerContextType>(
    () => ({
      isAuthenticated,
      toggleAuth,
      profile,
      library: effectiveLibrary,
      refreshLibrary,
      entitlements: effectiveEntitlements,
      continueWatching,
      isSearchOpen,
      openSearch,
      closeSearch,
      trailerModal,
      openTrailer,
      closeTrailer,
      lipaModal,
      openLipa,
      closeLipa,
      lastPurchaseSuccess,
      resetPurchaseState,
    }),
    [
      isAuthenticated,
      toggleAuth,
      profile,
      effectiveLibrary,
      refreshLibrary,
      effectiveEntitlements,
      continueWatching,
      isSearchOpen,
      openSearch,
      closeSearch,
      trailerModal,
      openTrailer,
      closeTrailer,
      lipaModal,
      openLipa,
      closeLipa,
      lastPurchaseSuccess,
      resetPurchaseState,
    ],
  );

  return (
    <CustomerContext.Provider value={contextValue}>
      {children}
    </CustomerContext.Provider>
  );
}

export function useCustomer() {
  const context = useContext(CustomerContext);
  if (!context) {
    throw new Error('useCustomer must be used within a CustomerProvider');
  }
  return context;
}
