'use client';

import React, { useId } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { AccessibleDialog } from './AccessibleDialog';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  isBusy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isBusy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const headingId = useId();

  return (
    <AccessibleDialog
      isOpen={isOpen}
      onClose={isBusy ? () => {} : onCancel}
      ariaLabelledBy={headingId}
      overlayClassName="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      panelClassName="relative z-10 w-full max-w-md rounded-2xl bg-[#111318] border border-[#262932] p-6 shadow-2xl animate-modal-enter space-y-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              tone === 'danger'
                ? 'bg-[#E50914]/15 border-[#E50914]/35 text-[#E50914]'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-400'
            }`}
          >
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 id={headingId} className="text-base font-bold text-white">
              {title}
            </h2>
            <p className="text-xs text-[#A6A8B0] leading-relaxed">{description}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={isBusy}
          aria-label="Close confirmation dialog"
          className="min-h-11 min-w-11 -mt-2 -mr-2 rounded-xl flex items-center justify-center text-[#A6A8B0] hover:text-white hover:bg-[#181A21] transition-colors cursor-pointer disabled:opacity-40"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#262932]">
        <button
          type="button"
          onClick={onCancel}
          disabled={isBusy}
          className="min-h-11 px-4 py-2 rounded-xl bg-[#181A21] hover:bg-[#1E2029] border border-[#262932] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-40"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => void onConfirm()}
          disabled={isBusy}
          className={`min-h-11 px-5 py-2 rounded-xl text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50 ${
            tone === 'danger'
              ? 'bg-[#E50914] hover:bg-[#B11226]'
              : 'bg-amber-600 hover:bg-amber-500'
          }`}
        >
          {isBusy ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </AccessibleDialog>
  );
}
