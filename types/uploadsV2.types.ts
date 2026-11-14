import { UploadCategory, UploadModule } from '@/lib/config/uploadModuleMap';

export const MAX_FILES_PER_REQUEST = 3;
export const MAX_REQUEST_BYTES = 30 * 1024 * 1024; // 30MB

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/m4a',
  'audio/webm',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export function isAllowedMimeType(mimeType: string): boolean {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType.toLowerCase());
}

export type UploadV2FileStatus = 'uploaded' | 'failed';

export interface UploadV2FileResult {
  name: string;
  status: UploadV2FileStatus;
  driveFileId?: string;
  errorClass?: string;
  errorMessage?: string;
}

export interface UploadsV2Response {
  results: UploadV2FileResult[];
}

export interface UploadFilesV2Params {
  module: UploadModule;
  category: UploadCategory;
  parentId: string;
  files: File[];
  onProgress?: (progress: { currentBatch: number; totalBatches: number; percentage: number }) => void;
}
