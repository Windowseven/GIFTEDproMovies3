import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth/AuthShell';
import { VerifyEmailForm } from '@/components/auth/VerifyEmailForm';

export const metadata: Metadata = {
  title: 'Verify Email — GIFTEDproMovies',
  description: 'Confirm your email address to activate your GIFTEDproMovies account.',
};

export default function VerifyEmailPage() {
  return (
    <AuthShell
      title="Email Verification"
      subtitle="Activate your account to access Swahili translated movies, series, and offline downloads"
    >
      <Suspense
        fallback={
          <div className="py-8 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-[#E50914]/30 border-t-[#E50914] rounded-full animate-spin" />
          </div>
        }
      >
        <VerifyEmailForm />
      </Suspense>
    </AuthShell>
  );
}
