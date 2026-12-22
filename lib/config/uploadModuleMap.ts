/**
 * Module + category -> Mongoose dot-path mapping for embedded Drive file arrays.
 * Confirmed single source of truth matching backend src/configs/uploadModuleMap.ts.
 *
 * orders paths confirmed against IOrder.
 * purchases paths confirmed against Purchase schema (attachments / unloadingPhotos / invoiceFiles).
 * Voice-note categories are not part of the purchase schema, so they are intentionally omitted here.
 *
 * leads: single 'lead-files' bucket -> Lead.uploadedFiles.
 *
 * Adding a new category later is a config change only.
 */

export type UploadCategory =
  | 'product'
  | 'vehicle'
  | 'invoice'
  | 'productVoiceNote'
  | 'vehicleVoiceNote'
  | 'invoiceVoiceNote'
  | 'lead-files'
  | 'refund-files';

export type UploadModule = 'orders' | 'purchases' | 'leads' | 'refunds';

export const UPLOAD_MODULE_FIELD_MAP: Record<
  UploadModule,
  Partial<Record<UploadCategory, string>>
> = {
  orders: {
    product: 'details.productDriveIds',
    vehicle: 'details.vehicleDriveIds',
    invoice: 'details.invoiceDriveId',
    productVoiceNote: 'details.productVoiceNoteDriveIds',
    vehicleVoiceNote: 'details.vehicleVoiceNoteDriveIds',
    invoiceVoiceNote: 'details.invoiceVoiceNoteDriveIds',
  },
  purchases: {
    product: 'attachments',
    vehicle: 'unloadingPhotos',
    invoice: 'invoiceFiles',
    // productVoiceNote / vehicleVoiceNote / invoiceVoiceNote intentionally
    // not mapped — the Purchase schema has no voice-note arrays.
  },
  leads: {
    'lead-files': 'uploadedFiles',
  },
  refunds: {
    'refund-files': 'refundFiles',
  },
};

export const ALLOWED_MODULES = Object.keys(UPLOAD_MODULE_FIELD_MAP) as UploadModule[];

/**
 * Resolves the Mongoose dot-path for a given module/category pair.
 * Returns undefined if the combination isn't configured — callers must treat
 * that as a validation failure (400), not attempt a DB write.
 */
export function resolveArrayFieldPath(
  module: UploadModule,
  category: UploadCategory
): string | undefined {
  return UPLOAD_MODULE_FIELD_MAP[module]?.[category];
}
