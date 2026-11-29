'use client';

import dynamic from 'next/dynamic';
import { useCustomer } from '@/context/CustomerContext';

const TrailerModal = dynamic(
  () => import('./TrailerModal').then((m) => m.TrailerModal),
  { ssr: false },
);

const LipaModal = dynamic(
  () => import('./LipaModal').then((m) => m.LipaModal),
  { ssr: false },
);

const SearchDrawer = dynamic(
  () => import('./SearchDrawer').then((m) => m.SearchDrawer),
  { ssr: false },
);

/**
 * Mounts interactive storefront modals strictly on demand so their JS chunks
 * are not downloaded during initial page paint.
 */
export function LazyCustomerModals() {
  const { trailerModal, lipaModal, isSearchOpen } = useCustomer();

  return (
    <>
      {trailerModal.isOpen && <TrailerModal />}
      {lipaModal.isOpen && <LipaModal />}
      {isSearchOpen && <SearchDrawer />}
    </>
  );
}
