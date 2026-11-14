import { useState, useCallback } from 'react';
import { uploadsV2Api } from '@/lib/api/endpoints/uploadsV2Api';
import { UploadCategory, UploadModule } from '@/lib/config/uploadModuleMap';
import { UploadV2FileResult } from '@/types/uploadsV2.types';

interface UseUploadsV2Options {
  module: UploadModule;
  category: UploadCategory;
  parentId: string;
  onSuccess?: (uploaded: UploadV2FileResult[]) => void;
  onError?: (error: Error) => void;
}

export function useUploadsV2({
  module,
  category,
  parentId,
  onSuccess,
  onError,
}: UseUploadsV2Options) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    currentBatch: number;
    totalBatches: number;
    percentage: number;
  } | null>(null);
  const [lastResults, setLastResults] = useState<UploadV2FileResult[]>([]);

  const upload = useCallback(
    async (files: File[]) => {
      if (!files || files.length === 0) return [];

      setIsUploading(true);
      setUploadProgress({ currentBatch: 0, totalBatches: 1, percentage: 0 });

      try {
        const response = await uploadsV2Api.uploadFiles({
          module,
          category,
          parentId,
          files,
          onProgress: (p) => setUploadProgress(p),
        });

        setLastResults(response.results);
        onSuccess?.(response.results);
        return response.results;
      } catch (err: any) {
        const error = err instanceof Error ? err : new Error(String(err));
        onError?.(error);
        throw error;
      } finally {
        setIsUploading(false);
        setUploadProgress(null);
      }
    },
    [module, category, parentId, onSuccess, onError]
  );

  return {
    upload,
    isUploading,
    uploadProgress,
    lastResults,
  };
}
