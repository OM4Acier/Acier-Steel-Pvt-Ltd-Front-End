import React, { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Leaf, Sparkles, AlertCircle, Paperclip } from 'lucide-react';
import type { CreateRefundInput, RefundFile, RefundRequest } from '@/types/refunds.types';
import { FileUploadSection } from '@/components/FileUploadSection';
import { uploadsV2Api } from '@/lib/api/endpoints/uploadsV2Api';
import { processFilesToPdf, pdfBytesToNativeFile, formatFileSize } from '@/lib/utils/pdfMergeUtils';
import { useUsersMap } from '@/hooks/useUsersMap';

export interface RefundFormDialogProps {
  refund?: RefundRequest | null;
  onSubmit: (values: CreateRefundInput) => Promise<RefundRequest | null>;
  onClose: () => void;
  onFilesChanged?: () => void;
}

const refundFormSchema = z.object({
  customerName: z.string().trim().min(1, 'Customer name is required'),
  amountRupees: z.number({ message: 'Amount is required' }).positive('Amount must be greater than 0'),
  bankDetails: z.string().trim().min(1, 'Bank details are required'),
  reason: z.string().trim().optional(),
});

type RefundFormValues = z.infer<typeof refundFormSchema>;

export const RefundFormDialog: React.FC<RefundFormDialogProps> = ({
  refund,
  onSubmit,
  onClose,
  onFilesChanged,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<RefundFile[]>(
    refund?.files ?? refund?.refundFiles ?? [],
  );
  const [createdRefund, setCreatedRefund] = useState<RefundRequest | null>(null);
  const { getUserName } = useUsersMap();
  const activeRefund = refund ?? createdRefund;
  const isEditing = Boolean(refund);
  const isRetryingUpload = Boolean(!refund && createdRefund);

  const mergePreview = useMemo(
    () =>
      pendingFiles.length > 0
        ? { fileCount: pendingFiles.length, totalSize: pendingFiles.reduce((sum, f) => sum + f.size, 0) }
        : null,
    [pendingFiles],
  );

  const handleFilesAdd = (files: File[]) => setPendingFiles((prev) => [...prev, ...files]);
  const handleFileRemove = (index: number) => setPendingFiles((prev) => prev.filter((_, i) => i !== index));

  const handleUploadedFileDelete = async (fileId: string) => {
    try {
      await uploadsV2Api.deleteFile('refunds', fileId);
      setUploadedFiles((prev) => prev.filter((f) => f.fileId !== fileId));
      onFilesChanged?.();
    } catch (err) {
      console.error('Failed to delete refund file:', err);
      setError('Failed to delete file. Please try again.');
    }
  };

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RefundFormValues>({
    resolver: zodResolver(refundFormSchema),
    defaultValues: {
      customerName: refund?.customerName ?? '',
      amountRupees: refund ? refund.amountPaise / 100 : undefined,
      bankDetails: refund?.bankDetails ?? '',
      reason: refund?.reason ?? '',
    },
  });

  const handleFormSubmit = handleSubmit(async (data) => {
    setIsSubmitting(true);
    setError(null);

    try {
      let targetRefund = activeRefund;

      // Save refund only when not already created in this dialog session.
      // Prevents duplicate refund creation when retrying a failed file upload.
      if (!isRetryingUpload) {
        try {
          const saved = await onSubmit({
            customerName: data.customerName,
            amountPaise: Math.round(data.amountRupees * 100),
            bankDetails: data.bankDetails,
            reason: data.reason || '',
          });
          if (!saved?.id) {
            setError(
              isEditing
                ? 'Failed to update refund request.'
                : 'Refund was saved but its id was not returned.',
            );
            return;
          }
          targetRefund = saved;
          if (!isEditing) {
            setCreatedRefund(saved);
          }
        } catch (err) {
          setError(
            isEditing
              ? 'Failed to update refund request.'
              : 'Failed to create refund request.',
          );
          console.error('Refund save error:', err);
          return;
        }
      }

      // Merge pending files into a single PDF and upload via V2 endpoint.
      if (pendingFiles.length > 0) {
        const targetId = targetRefund?.id ?? null;
        if (!targetId) {
          setError('Refund was saved but its id was not returned; files were not uploaded.');
          return;
        }
        try {
          const { pdfBytes, filename } = await processFilesToPdf(pendingFiles, 'refund-files');
          const nativePdfFile = pdfBytesToNativeFile(pdfBytes, filename);
          const uploadRes = await uploadsV2Api.uploadFiles({
            module: 'refunds',
            category: 'refund-files',
            parentId: targetId,
            files: [nativePdfFile],
          });
          const results = uploadRes?.results ?? [];
          const uploaded = results
            .filter((r) => r.status === 'uploaded' && r.driveFileId)
            .map((r) => ({ fileId: r.driveFileId as string, filename: r.name }));
          const failed = results.filter((r) => r.status !== 'uploaded');

          if (uploaded.length > 0) {
            setUploadedFiles((prev) => [...prev, ...uploaded]);
            onFilesChanged?.();
          }

          if (failed.length > 0 || uploaded.length === 0) {
            setError('Refund saved, but file upload failed. Click "Retry File Upload" to try again.');
            return;
          }

          setPendingFiles([]);
          console.info(`Uploaded ${filename} (${formatFileSize(pdfBytes.length)})`);
        } catch (err) {
          setError('Refund saved, but file upload failed. Click "Retry File Upload" to try again.');
          console.error('Refund file upload error:', err);
          return;
        }
      }

      onClose();
    } finally {
      setIsSubmitting(false);
    }
  });

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg lg:max-w-4xl glass-strong border border-border/30 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600">
              {isEditing ? <Leaf className="w-5 h-5 text-white" /> : <Sparkles className="w-5 h-5 text-white" />}
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-xl font-bold">
                {isEditing ? `Edit Refund: ${refund?.customerName}` : 'New Refund Request'}
              </DialogTitle>
              {isEditing && refund?.createdBy && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  Created by {getUserName(refund.createdBy)}
                </p>
              )}
            </div>
          </div>
          <DialogDescription className="text-muted-foreground">
            {isEditing
              ? 'Update the customer details, amount, or reason for this refund.'
              : 'Enter the customer details, refund amount, and reason.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleFormSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Customer Name</label>
                <Input
                  {...register('customerName')}
                  placeholder="e.g. Aarav Sharma"
                  disabled={isSubmitting}
                />
                {errors.customerName && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.customerName.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Amount (₹)</label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  {...register('amountRupees', { valueAsNumber: true })}
                  placeholder="e.g. 499.00"
                  disabled={isSubmitting}
                />
                {errors.amountRupees && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.amountRupees.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Bank Details &amp; Refund Information
                </label>
                <Textarea
                  {...register('bankDetails')}
                  placeholder="Enter bank details, transaction date, or any information to share with the approver team…"
                  rows={4}
                  disabled={isSubmitting}
                />
                {errors.bankDetails && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.bankDetails.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Refund Reason (Optional)</label>
                <Input
                  {...register('reason')}
                  placeholder="e.g. Duplicate payment, order cancelled"
                  disabled={isSubmitting}
                />
                {errors.reason && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.reason.message}</p>
                )}
              </div>
            </div>

            <div className="min-w-0">
              <FileUploadSection
                stage="refund-files"
                title="Refund Files"
                icon={<Paperclip className="w-5 h-5 text-gray-500 dark:text-gray-400" />}
                pendingFiles={pendingFiles}
                uploadedFiles={uploadedFiles}
                canEdit={!isSubmitting}
                canDelete={!isSubmitting}
                onFilesAdd={handleFilesAdd}
                onFileRemove={handleFileRemove}
                onUploadedFileDelete={handleUploadedFileDelete}
                mergePreview={mergePreview}
                defaultOpen={true}
                emptyMessage={isEditing ? 'No files attached to this refund yet.' : 'Files will be uploaded after the refund is created.'}
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 text-sm text-red-700 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white"
            >
              {isSubmitting
                ? 'Saving…'
                : isRetryingUpload
                  ? pendingFiles.length > 0
                    ? 'Retry File Upload'
                    : 'Done'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Refund'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
