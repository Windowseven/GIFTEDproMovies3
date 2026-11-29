'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Eye, EyeOff, ShieldAlert, Trash2, UserX } from 'lucide-react';
import { authApi } from '@/lib/api/authApi';
import { useAuth } from '@/context/AuthContext';

const REQUIRED_CONFIRMATION = 'DELETE MY ACCOUNT';

export function DangerZone() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [authMethod, setAuthMethod] = useState<'password' | 'google'>('password');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [confirmationText, setConfirmationText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStaffAccount = user?.role === 'ADMIN' || user?.role === 'MEDIA_TEAM';
  const isConfirmationMatch = confirmationText.trim() === REQUIRED_CONFIRMATION;

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isConfirmationMatch) {
      setError(`Please type "${REQUIRED_CONFIRMATION}" exactly to confirm permanent deletion.`);
      return;
    }

    if (authMethod === 'password' && !currentPassword) {
      setError('Please enter your current password to verify your identity.');
      return;
    }

    if (authMethod === 'google' && !confirmEmail.trim()) {
      setError('Please enter your account email address to verify your identity.');
      return;
    }

    setIsDeleting(true);
    try {
      await authApi.deleteAccount({
        confirmationText: confirmationText.trim(),
        currentPassword: authMethod === 'password' ? currentPassword : undefined,
        confirmEmail: authMethod === 'google' ? confirmEmail.trim() : undefined,
      });

      await refreshUser();
      router.push('/?accountDeleted=1');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete your account. Please verify your credentials and try again.',
      );
      setIsDeleting(false);
    }
  };

  return (
    <section
      id="danger-zone"
      className="p-6 sm:p-8 rounded-3xl bg-[#111318] border border-red-950/60 space-y-5 scroll-mt-28"
    >
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-400">
          <UserX className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-red-400">
            Danger Zone: Delete Account &amp; Personal Data
          </h2>
          <p className="text-xs text-gray-400 leading-relaxed max-w-2xl">
            Under Tanzania Personal Data Protection Act 2022 §34, you can permanently delete and anonymize your account immediately.
            All active passes, offline licenses, sessions, and registered devices will be terminated and forfeited.
            Pseudonymized financial transaction ledgers are retained for 7 years pursuant to the Tanzania Tax Administration Act 2015 (ADR-027).
          </p>
        </div>
      </div>

      {isStaffAccount ? (
        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-300 text-xs flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <p className="leading-relaxed">
            Staff and administrator accounts cannot be self-deleted to preserve governance integrity. Contact a system administrator to deactivate or reassign this account.
          </p>
        </div>
      ) : !isFormOpen ? (
        <div className="pt-1 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsFormOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-red-950/50 hover:bg-red-900/60 border border-red-500/50 text-red-300 font-mono text-xs font-bold transition-colors inline-flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Permanently Delete My Account</span>
          </button>
          <Link
            href="/account-deletion"
            className="text-xs text-gray-400 hover:text-white underline font-mono"
          >
            Read Account Deletion Policy
          </Link>
          <Link
            href="/privacy"
            className="text-xs text-gray-400 hover:text-white underline font-mono"
          >
            Privacy Policy
          </Link>
        </div>
      ) : (
        <form onSubmit={handleDelete} className="space-y-4 p-5 rounded-2xl bg-[#0C0D12] border border-red-500/30 max-w-xl">
          <div className="flex items-start gap-2.5 text-xs text-red-300 bg-red-950/30 border border-red-500/30 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <p className="leading-relaxed">
              This action is <strong>permanent and irreversible</strong>. Your email and login credentials will be wiped, all devices and sessions revoked, and any active passes forfeited without refund.
            </p>
          </div>

          {error && (
            <div id="danger-zone-error" role="alert" aria-live="assertive" className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Switch between password vs Google-only verification */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <button
              type="button"
              aria-pressed={authMethod === 'password'}
              onClick={() => {
                setAuthMethod('password');
                setError(null);
              }}
              className={`min-h-11 px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                authMethod === 'password'
                  ? 'bg-red-950/50 border-red-500/50 text-white'
                  : 'bg-[#111318] border-[#262932] text-[#B8BCC6] hover:text-white'
              }`}
            >
              Password Account
            </button>
            <button
              type="button"
              aria-pressed={authMethod === 'google'}
              onClick={() => {
                setAuthMethod('google');
                setError(null);
              }}
              className={`min-h-11 px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                authMethod === 'google'
                  ? 'bg-red-950/50 border-red-500/50 text-white'
                  : 'bg-[#111318] border-[#262932] text-[#B8BCC6] hover:text-white'
              }`}
            >
              Google Sign-In Only (No Password)
            </button>
          </div>

          {authMethod === 'password' ? (
            <div className="space-y-1.5">
              <label htmlFor="delete-current-password" className="block text-xs font-mono uppercase tracking-wider text-gray-200">
                Re-enter Current Password
              </label>
              <div className="relative">
                <input
                  id="delete-current-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  disabled={isDeleting}
                  aria-invalid={Boolean(error) || undefined}
                  aria-describedby={error ? 'danger-zone-error' : undefined}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="w-full min-h-11 px-4 py-2.5 bg-[#111318] border border-[#262932] rounded-xl text-sm text-white placeholder-[#8A8E99] focus:border-red-500 focus:ring-1 focus:ring-red-500/30 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide current password' : 'Show current password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 min-w-11 px-3 flex items-center justify-center text-[#B8BCC6] hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="delete-confirm-email" className="block text-xs font-mono uppercase tracking-wider text-gray-200">
                Confirm Your Account Email
              </label>
              <input
                id="delete-confirm-email"
                type="email"
                required
                disabled={isDeleting}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? 'danger-zone-error' : undefined}
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
                placeholder={user?.email || 'you@example.com'}
                className="w-full min-h-11 px-4 py-2.5 bg-[#111318] border border-[#262932] rounded-xl text-sm text-white placeholder-[#8A8E99] focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="delete-confirmation-text" className="block text-xs font-mono uppercase tracking-wider text-gray-200">
              Type <span className="text-red-400 font-bold">{REQUIRED_CONFIRMATION}</span> to confirm
            </label>
            <input
              id="delete-confirmation-text"
              type="text"
              required
              disabled={isDeleting}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'danger-zone-error' : undefined}
              value={confirmationText}
              onChange={(e) => setConfirmationText(e.target.value)}
              placeholder={REQUIRED_CONFIRMATION}
              className="w-full min-h-11 px-4 py-2.5 bg-[#111318] border border-[#262932] rounded-xl text-sm text-white placeholder-[#8A8E99] focus:border-red-500 focus:ring-1 focus:ring-red-500/30 font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={isDeleting || !isConfirmationMatch}
              className="min-h-11 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-gray-800 disabled:text-gray-400 text-white font-mono text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>{isDeleting ? 'Deleting & Anonymizing...' : 'Permanently Delete Account'}</span>
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => {
                setIsFormOpen(false);
                setError(null);
                setCurrentPassword('');
                setConfirmEmail('');
                setConfirmationText('');
              }}
              className="min-h-11 px-4 py-2.5 rounded-xl bg-[#181A21] hover:bg-[#262932] border border-[#262932] text-gray-200 font-mono text-xs transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
