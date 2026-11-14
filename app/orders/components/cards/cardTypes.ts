// app/orders/components/cards/cardTypes.ts
import React from 'react';
import { OrderStatus, CustomerPaymentStatus, TransportProvider, MeasurementKata } from '../../types';
import { UserRole, UserProfile } from '@/types/rbac.types';

// Generic text-input change handler (id-driven, same contract as handleTextChange)
export type TextChangeHandler = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;

export interface ClientStatusCardProps {
  isEditMode: boolean;
  role: UserRole | null;
  status: OrderStatus | undefined;
  customerPaymentStatus: CustomerPaymentStatus | undefined;
  client: string;
  contactNo: string;
  organizationContact: string;
  partDelivery: boolean;
  isHighPriority: boolean;
  orderDate: string | undefined;
  isAdditionalInfoOpen: boolean;
  onAdditionalInfoToggle: () => void;
  onTextChange: TextChangeHandler;
  onPaymentStatusChange: (value: string) => void;
  onPartDeliveryChange: (checked: boolean) => void;
  onHighPriorityChange: (checked: boolean) => void;
  onStatusSelectChange: (value: string) => void;
  /** Opens the customer (billing/shipping/contact) edit dialog. */
  onEditCustomer: () => void;
  // ── Edit-mode customer info sync (shipping address selection) ──
  /** Resolved customer's shipping addresses (labels), for selection in edit mode. */
  shippingAddresses?: string[];
  /** Currently-selected shipping address (label). */
  selectedShippingAddress?: string;
  /** Called when the operator picks a shipping address in edit mode. */
  onShippingAddressChange?: (address: string) => void;
  // ── Permission flags (computed by parent) ──
  canEditClient: boolean;
  canEditContact: boolean;
  canEditPaymentStatus: boolean;
  canEditPartDelivery: boolean;
  canEditHighPriority: boolean;
  canEditStatusSelect: boolean;
  deoNo?: string;
  onShowMessage?: (msg: { type: 'success' | 'error' | 'info' | 'warning'; text: string }) => void;
}

export interface DeliveryVehicleCardProps {
  isEditMode: boolean;
  role: UserRole | null;
  isOperationsRole: boolean;
  canEditSite: boolean;
  measurementKata?: MeasurementKata;
  transportProvider?: TransportProvider;
  transportProviderName?: string;
  vehicleNo?: string;
  siteDeliveryInfo?: string;
  isVehicleSectionOpen: boolean;
  onVehicleSectionToggle: () => void;
  onTextChange: TextChangeHandler;
  onWeightScaleChange: (value: string) => void;
  onTransportProviderChange: (value: string) => void;
  vehicleDriveIds: { fileId: string; filename: string; fileName?: string; _id?: string }[];
  pendingVehicleFiles: File[];
  mergePreviewVehicle?: { fileCount: number; totalSize: number };
  onVehicleFileAdd: (files: File[]) => void;
  onVehicleFileRemove: (index: number) => void;
  onDeleteUploadedFile: (fileId: string, stage: 'vehicle') => void;
  // ── Permission flags (computed by parent) ──
  canEditMeasurementKata: boolean;
  canEditTransportProvider: boolean;
  canEditVehicleNo: boolean;
  canEditSiteInfo: boolean;
  canEditVehicleFiles: boolean;
}

export interface ProductDetailsCardProps {
  isEditMode: boolean;
  role: UserRole | null;
  currentUserProfile: UserProfile | null;   // required by AudioManager's `currentUser` prop
  products: string;
  deoNo: string;
  productVoiceNoteDriveIds: { fileId: string; filename: string; _id: string }[];
  productDriveIds: { fileId: string; filename: string; fileName?: string; _id?: string }[];
  pendingProductAudioFiles: File[];
  pendingProductFiles: File[];
  mergePreviewProduct?: { fileCount: number; totalSize: number };
  isProductSectionOpen: boolean;
  onProductSectionToggle: () => void;
  onTextChange: TextChangeHandler;
  onProductFileAdd: (files: File[]) => void;
  onProductFileRemove: (index: number) => void;
  onProductAudioStaged: (files: File[]) => void;
  onProductAudioRemoved: (index: number) => void;
  onDeleteUploadedFile: (fileId: string, stage: 'product' | 'vehicle' | 'invoice') => void;
  onUploadComplete: () => void;
  // Real-time values mirrored into the products text (live, recomputed on change)
  transportProvider?: TransportProvider;
  transportProviderName?: string;
  measurementKata?: MeasurementKata;
  customerPaymentStatus?: CustomerPaymentStatus;
  // ── Permission flags (computed by parent) ──
  canEditProducts: boolean;
  canEditProductFiles: boolean;
}

export interface InvoiceDetailsCardProps {
  isEditMode: boolean;
  role: UserRole | null;
  currentUserProfile: UserProfile | null;   // required by AudioManager's `currentUser` prop
  status: OrderStatus | undefined;
  deoNo: string;
  invoiceDetails?: string;
  invoiceNo?: string;
  invoiceIssueDate?: string;
  invoiceVoiceNoteDriveIds: { fileId: string; filename: string; _id: string }[];
  invoiceDriveId: { fileId: string; filename: string; fileName?: string; _id?: string }[];
  pendingInvoiceAudioFiles: File[];
  pendingInvoiceFiles: File[];
  isInvoiceSectionOpen: boolean;
  onInvoiceSectionToggle: () => void;
  onTextChange: TextChangeHandler;
  onInvoiceFileAdd: (files: File[]) => void;
  onInvoiceFileRemove: (index: number) => void;
  onInvoiceAudioStaged: (files: File[]) => void;
  onInvoiceAudioRemoved: (index: number) => void;
  onDeleteUploadedFile: (fileId: string, stage: 'invoice') => void;
  onUploadComplete: () => void;
  // ── Permission flags (computed by parent) ──
  canEditInvoiceDetails: boolean;
  canEditInvoiceNo: boolean;
  canEditInvoiceIssueDate: boolean;
  canEditInvoiceFiles: boolean;
}

export interface OrderActionsFooterProps {
  isEditMode: boolean;
  isSaving: boolean;
  isMarkingPaid: boolean;
  isCreatingPartDelivery: boolean;
  isMoreActionsOpen: boolean;
  role: UserRole | null;
  status: OrderStatus | undefined;
  customerPaymentStatus: CustomerPaymentStatus | undefined;
  partDelivery: boolean | undefined;
  isPaymentPending: boolean;
  hasChanges: boolean;
  pendingChangesSummary: { textFieldCount: number; fileCount: number };
  onCancelEdit: () => void;
  onSaveAll: () => void;
  onEditOrder: () => void;
  onApprove: () => void;
  onReadyForDispatch: () => void;
  onPartDelivery: () => void;
  onDispatchedInvoiced: () => void;
  onComplete: () => void;
  onMoreActionsOpenChange: (open: boolean) => void;
  onMarkAsPaid: () => void;
  onCancelOrder: () => void;
  onDeleteClick: () => void;
  deoNo: string;
  currentUserProfile: UserProfile | null;
}
