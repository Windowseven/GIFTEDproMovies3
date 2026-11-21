import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth/AuthShell';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

export const metadata: Metadata = {
  title: 'Set New Password — GIFTEDproMovies',
  description: 'Choose a new password for your GIFTEDproMovies account.',
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Create New Password"
      subtitle="Use at least 8 characters including uppercase, lowercase, and a number"
    >
      <Suspense
        fallback={
          <div className="py-8 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-[#E50914]/30 border-t-[#E50914] rounded-full animate-spin" />
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
