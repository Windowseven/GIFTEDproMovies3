'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  UploadCloud,
  X,
  FileVideo,
  Download,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { UploadLifecycleState } from '@/types/mediaTeam';
import { staffCatalogApi, type StaffCatalogItemRecord } from '@/lib/api/staffCatalogApi';
import { staffMediaApi } from '@/lib/api/staffMediaApi';

interface MediaUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadSuccess?: (fileName: string, assetKind: string) => void;
}

interface UploadTargetOption {
  targetId: string;
  contentId: string;
  contentKind: 'movie' | 'episode';
  editionId?: string;
  djId?: string;
  label: string;
}

export const MediaUploadModal: React.FC<MediaUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadSuccess,
}) => {
  const [uploadState, setUploadState] = useState<UploadLifecycleState>('IDLE');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileType, setFileType] = useState<'download' | 'streaming'>('download');
  const [catalogItems, setCatalogItems] = useState<StaffCatalogItemRecord[]>([]);
  const [isLoadingTargets, setIsLoadingTargets] = useState(false);
  const [selectedTargetKey, setSelectedTargetKey] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedStorageKey, setCompletedStorageKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    async function loadTargets() {
      setIsLoadingTargets(true);
      try {
        const items = await staffCatalogApi.listCatalog({ limit: 100 });
        if (!cancelled) {
          setCatalogItems(items || []);
        }
      } catch {
        if (!cancelled) {
          setCatalogItems([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingTargets(false);
        }
      }
    }
    void loadTargets();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const targetOptions = useMemo<UploadTargetOption[]>(() => {
    const options: UploadTargetOption[] = [];
    for (const item of catalogItems) {
      if (item.contentType === 'movie') {
        for (const edition of item.editions || []) {
          options.push({
            targetId: edition.id,
            contentId: item.id,
            contentKind: 'movie',
            editionId: edition.id,
            djId: edition.djId,
            label: `[Movie] ${item.title} — ${edition.djStageName}${edition.isDefault ? ' (Default)' : ''}`,
          });
        }
      } else {
        for (const season of item.seasons || []) {
          for (const ep of season.episodes || []) {
            options.push({
              targetId: ep.id,
              contentId: ep.id,
              contentKind: 'episode',
              djId: ep.djId || undefined,
              label: `[Series] ${item.title} — S${season.seasonNumber}E${ep.episodeNumber}: ${ep.title}`,
            });
          }
        }
      }
    }
    return options;
  }, [catalogItems]);

  const effectiveTargetKey = selectedTargetKey || targetOptions[0]?.targetId || '';
  const selectedTarget = targetOptions.find((t) => t.targetId === effectiveTargetKey) || null;

  if (!isOpen) return null;

  const handleReset = () => {
    setUploadState('IDLE');
    setProgressPercent(0);
    setSelectedFile(null);
    setErrorMessage(null);
    setCompletedStorageKey(null);
  };

  const handleStartUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedTarget) {
      setErrorMessage('Select a valid Movie Edition or Series Episode before uploading.');
      return;
    }
    if (!selectedFile) {
      setErrorMessage('Please select a real media file from your computer.');
      return;
    }

    try {
      // Step 1: Request authoritative presigned Cloudflare R2 upload intent
      setUploadState('PREPARING');
      setProgressPercent(5);
      const intent = await staffMediaApi.createUploadIntent({
        contentKind: selectedTarget.contentKind,
        contentId: selectedTarget.contentId,
        editionId: selectedTarget.editionId,
        djId: selectedTarget.djId,
        fileType,
        contentType: selectedFile.type || 'video/mp4',
        contentLengthBytes: selectedFile.size,
      });

      // Step 2: Direct browser-to-R2 PUT with real byte progress
      setUploadState('UPLOADING');
      await staffMediaApi.uploadFileToPresignedUrl(
        intent.uploadUrl,
        selectedFile,
        intent.headers,
        (pct) => setProgressPercent(pct),
      );

      // Step 3: Notify backend to verify object & transition media status to processing
      setUploadState('PROCESSING');
      await staffMediaApi.completeUpload({
        storageKey: intent.storageKey,
        contentKind: selectedTarget.contentKind,
        targetId: selectedTarget.targetId,
        fileType,
      });

      setCompletedStorageKey(intent.storageKey);
      setProgressPercent(100);
      setUploadState('COMPLETED');
    } catch (err: unknown) {
      setUploadState('FAILED');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Media ingestion failed. Verify R2 credentials, permissions, and file size.',
      );
    }
  };

  const handleFinish = () => {
    if (onUploadSuccess && selectedFile) {
      onUploadSuccess(
        selectedFile.name,
        fileType === 'download' ? 'DOWNLOAD_FILE' : 'STREAMING_VIDEO',
      );
    }
    handleReset();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#111318] border border-[#262932] rounded-2xl w-full max-w-lg shadow-2xl p-6 relative overflow-hidden">
        <button
          onClick={() => {
            handleReset();
            onClose();
          }}
          className="absolute top-5 right-5 p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#181A21] text-[#D6A84F] border border-[#262932] uppercase">
            Cloudflare R2 Direct Ingestion
          </span>
        </div>
        <h2 className="text-xl font-black text-white tracking-tight">
          Upload Media Asset to R2
        </h2>
        <p className="text-xs text-[#A6A8B0] mt-1 mb-5">
          Uploads directly to Cloudflare R2 using signed upload intents and registers the object key in PostgreSQL.
        </p>

        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-xs text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {(uploadState === 'IDLE' || uploadState === 'FAILED') && (
          <form onSubmit={handleStartUpload} className="space-y-4 text-xs">
            {/* Target Media Delivery Type */}
            <div>
              <label className="block text-[#A6A8B0] font-medium mb-1.5">
                Delivery Asset Type *
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFileType('download')}
                  className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 font-medium transition-all ${
                    fileType === 'download'
                      ? 'bg-[#181A21] text-white border-emerald-500/50 ring-1 ring-emerald-500/30'
                      : 'bg-[#111318] text-[#A6A8B0] border-[#262932] hover:text-white hover:bg-[#181A21]'
                  }`}
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>Offline Download MP4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFileType('streaming')}
                  className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 font-medium transition-all ${
                    fileType === 'streaming'
                      ? 'bg-[#181A21] text-white border-blue-500/50 ring-1 ring-blue-500/30'
                      : 'bg-[#111318] text-[#A6A8B0] border-[#262932] hover:text-white hover:bg-[#181A21]'
                  }`}
                >
                  <FileVideo className="w-4 h-4 text-blue-400" />
                  <span>Streaming Master</span>
                </button>
              </div>
            </div>

            {/* Target Edition or Episode Selector */}
            <div>
              <label className="block text-[#A6A8B0] font-medium mb-1.5">
                Target Movie Edition / Series Episode *
              </label>
              {isLoadingTargets ? (
                <div className="p-3 rounded-xl bg-[#181A21] border border-[#262932] flex items-center gap-2 text-gray-400 font-mono">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading catalog editions &amp; episodes...</span>
                </div>
              ) : targetOptions.length === 0 ? (
                <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-300">
                  No movie editions or series episodes exist yet. Create a title and attach a DJ edition or episode first.
                </div>
              ) : (
                <select
                  value={effectiveTargetKey}
                  onChange={(e) => setSelectedTargetKey(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#181A21] border border-[#262932] text-white focus:outline-none focus:border-[#E50914]"
                >
                  {targetOptions.map((opt) => (
                    <option key={opt.targetId} value={opt.targetId}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Local File Input */}
            <div>
              <label className="block text-[#A6A8B0] font-medium mb-1.5">
                Media File (MP4 / MKV / MOV) *
              </label>
              <label className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed border-[#262932] hover:border-[#E50914]/60 bg-[#0C0D12] cursor-pointer transition-colors text-center space-y-2">
                <UploadCloud className="w-7 h-7 text-gray-400" />
                <span className="text-white font-semibold">
                  {selectedFile ? selectedFile.name : 'Click to select video file'}
                </span>
                <span className="text-[11px] font-mono text-gray-500">
                  {selectedFile
                    ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • ${selectedFile.type || 'video/mp4'}`
                    : 'Direct signed PUT upload to Cloudflare R2'}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/x-matroska,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setSelectedFile(file);
                    setErrorMessage(null);
                  }}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleReset();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl bg-[#181A21] hover:bg-[#262932] text-gray-300 border border-[#262932] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedFile || !selectedTarget}
                className="px-5 py-2.5 rounded-xl bg-[#E50914] hover:bg-[#B11226] disabled:bg-gray-800 disabled:text-gray-500 text-white font-bold inline-flex items-center gap-2"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Start R2 Upload</span>
              </button>
            </div>
          </form>
        )}

        {(uploadState === 'PREPARING' || uploadState === 'UPLOADING' || uploadState === 'PROCESSING') && (
          <div className="py-6 space-y-4 text-center">
            <RefreshCw className="w-8 h-8 text-[#E50914] animate-spin mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">
                {uploadState === 'PREPARING'
                  ? 'Requesting signed Cloudflare R2 upload intent...'
                  : uploadState === 'UPLOADING'
                    ? `Uploading to R2 (${progressPercent}%)...`
                    : 'Confirming upload & registering object key...'}
              </p>
              <p className="text-xs font-mono text-gray-400 truncate">
                {selectedFile?.name}
              </p>
            </div>
            <div className="w-full h-2 rounded-full bg-[#181A21] overflow-hidden border border-[#262932]">
              <div
                className="h-full bg-[#E50914] transition-all duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {uploadState === 'COMPLETED' && (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">R2 Upload Registered</h3>
              <p className="text-xs text-gray-400">
                File uploaded and transitioned to <strong className="text-emerald-400">processing</strong> in PostgreSQL.
              </p>
              {completedStorageKey && (
                <p className="text-[10px] font-mono text-gray-500 break-all pt-1">
                  Key: {completedStorageKey}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleFinish}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
