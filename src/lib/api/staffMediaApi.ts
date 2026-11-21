import { apiFetch } from './client';

export interface CreateUploadIntentRequest {
  contentKind: 'movie' | 'episode';
  contentId: string;
  editionId?: string;
  djId?: string;
  fileType: 'streaming' | 'download';
  contentType: string;
  contentLengthBytes: number;
}

export interface UploadIntentResponse {
  uploadUrl: string;
  storageKey: string;
  expiresInSeconds: number;
  headers?: Record<string, string>;
}

export interface UploadCompleteRequest {
  storageKey: string;
  contentKind: 'movie' | 'episode';
  targetId: string;
  fileType: 'streaming' | 'download';
}

export interface UploadCompleteResponse {
  success: boolean;
  targetId: string;
  status: string;
}

export interface StaffPreviewTokenResponse {
  previewUrl: string;
  expiresAt: string;
  expiresInSeconds: number;
}

export const staffMediaApi = {
  async createUploadIntent(payload: CreateUploadIntentRequest): Promise<UploadIntentResponse> {
    return apiFetch<UploadIntentResponse>('/media/upload-intent', {
      method: 'POST',
      body: payload,
    });
  },

  async uploadFileToPresignedUrl(
    uploadUrl: string,
    file: File,
    headers?: Record<string, string>,
    onProgress?: (percent: number) => void,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);
      xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
      if (headers) {
        for (const [key, value] of Object.entries(headers)) {
          if (key.toLowerCase() !== 'content-type' && key.toLowerCase() !== 'host') {
            xhr.setRequestHeader(key, value);
          }
        }
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve();
        } else {
          reject(new Error(`Cloudflare R2 upload failed with HTTP ${xhr.status}`));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading media file to Cloudflare R2.'));
      };

      xhr.send(file);
    });
  },

  async completeUpload(payload: UploadCompleteRequest): Promise<UploadCompleteResponse> {
    return apiFetch<UploadCompleteResponse>('/media/upload-complete', {
      method: 'POST',
      body: payload,
    });
  },

  async createPreviewToken(editionId: string): Promise<StaffPreviewTokenResponse> {
    return apiFetch<StaffPreviewTokenResponse>(
      `/staff/media/${encodeURIComponent(editionId)}/preview-token`,
      { method: 'POST' },
    );
  },

  async supersedeMedia(payload: {
    contentKind: 'movie' | 'episode';
    targetId: string;
    fileType: 'streaming' | 'download';
    newStorageKey: string;
    reason: string;
  }) {
    return apiFetch('/media/supersede', {
      method: 'POST',
      body: payload,
    });
  },
};
