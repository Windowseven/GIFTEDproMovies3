'use client';

import { useEffect, useState } from 'react';
import { staffCatalogApi } from '@/lib/api/staffCatalogApi';

export interface StaffTaxonomyDjOption {
  id: string;
  name: string;
  stageName: string;
  dialect: string;
  tier: string;
  activeTitlesCount: number;
}

export function useStaffTaxonomies() {
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [availableCountries, setAvailableCountries] = useState<string[]>([]);
  const [availableDjs, setAvailableDjs] = useState<StaffTaxonomyDjOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await staffCatalogApi.listTaxonomies();
        if (cancelled) return;
        setAvailableCategories(
          (res.categories || []).filter((c) => c.isActive).map((c) => c.name),
        );
        setAvailableCountries(
          (res.countries || []).filter((c) => c.isActive).map((c) => c.name),
        );
        setAvailableDjs(
          (res.voiceArtists || [])
            .filter((d) => d.isActive)
            .map((d) => ({
              id: d.id,
              name: d.stageName || d.name,
              stageName: d.stageName || d.name,
              dialect: d.bio || 'Swahili Commentary',
              tier: 'Approved',
              activeTitlesCount: 0,
            })),
        );
      } catch {
        if (!cancelled) {
          setAvailableCategories([]);
          setAvailableCountries([]);
          setAvailableDjs([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    availableCategories,
    availableCountries,
    availableDjs,
    isLoading,
  };
}
