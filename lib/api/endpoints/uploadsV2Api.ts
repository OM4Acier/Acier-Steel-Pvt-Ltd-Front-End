import { apiClient } from '../client';
import { resolveArrayFieldPath } from '@/lib/config/uploadModuleMap';
import {
  UploadFilesV2Params,
  UploadsV2Response,
  UploadV2FileResult,
  MAX_FILES_PER_REQUEST,
  MAX_REQUEST_BYTES,
  isAllowedMimeType,
} from '@/types/uploadsV2.types';

/**
 * Splits a list of files into chunks respecting MAX_FILES_PER_REQUEST (3)
 * and MAX_REQUEST_BYTES (30MB).
 */
function chunkFiles(files: File[]): File[][] {
  const chunks: File[][] = [];
  let currentChunk: File[] = [];
  let currentChunkSize = 0;

  for (const file of files) {
    const exceedsFileCount = currentChunk.length >= MAX_FILES_PER_REQUEST;
    const exceedsSize = currentChunk.length > 0 && currentChunkSize + file.size > MAX_REQUEST_BYTES;

    if (exceedsFileCount || exceedsSize) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentChunkSize = 0;
    }

    currentChunk.push(file);
    currentChunkSize += file.size;
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
}

export const uploadsV2Api = {
  /**
   * Upload files using the V2 central hub with multipart/form-data.
   * POST /api/uploads/v2
   */
  uploadFiles: async ({
    module,
    category,
    parentId,
    files,
    onProgress,
  }: UploadFilesV2Params): Promise<UploadsV2Response> => {
    if (!files || files.length === 0) {
      throw new Error('No files provided for upload');
    }

    // Pre-flight check: validate module + category against single source of truth
    const fieldPath = resolveArrayFieldPath(module, category);
    if (!fieldPath) {
      throw new Error(`Invalid category "${category}" for module "${module}"`);
    }

    // Pre-flight MIME validation
    for (const file of files) {
      if (file.type && !isAllowedMimeType(file.type)) {
        throw new Error(`Unsupported MIME type: "${file.type}" for file "${file.name}"`);
      }
    }

    const chunks = chunkFiles(files);
    const aggregatedResults: UploadV2FileResult[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const formData = new FormData();
      formData.append('module', module);
      formData.append('category', category);
      formData.append('parentId', parentId);

      for (const file of chunk) {
        formData.append('files', file, file.name);
      }

      const response = await apiClient.post<UploadsV2Response>(
        '/uploads/v2',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      if (!response) {
        throw new Error('Upload request cancelled');
      }

      if (Array.isArray(response.results)) {
        aggregatedResults.push(...response.results);
      }

      if (onProgress) {
        onProgress({
          currentBatch: i + 1,
          totalBatches: chunks.length,
          percentage: Math.round(((i + 1) / chunks.length) * 100),
        });
      }
    }

    return { results: aggregatedResults };
  },

  /**
   * Delete an uploaded file by module and fileId.
   * DELETE /api/uploads/v2/file/:module/:fileId
   */
  deleteFile: async (
    module: string,
    fileId: string
  ): Promise<{ success: boolean; message?: string }> => {
    const res = await apiClient.delete<{ success: boolean; message?: string }>(
      `/uploads/v2/file/${encodeURIComponent(module)}/${encodeURIComponent(fileId)}`
    );
    if (!res) throw new Error('Delete request cancelled');
    return res;
  },
};
