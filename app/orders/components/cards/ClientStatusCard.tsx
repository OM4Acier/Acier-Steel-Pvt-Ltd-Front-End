// app/orders/components/cards/ClientStatusCard.tsx
import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import {
  User as UserIcon, Phone, MessageCircle, Calendar, Package, Zap,
  DollarSign, History, ChevronDown, ChevronUp, Edit2, MapPin, Loader2,
} from 'lucide-react';
import { UserStarIcon } from '@/components/icons/UserStarIcon';
import { ordersApi } from '@/lib/api/endpoints/ordersApi';
import {
  isOperations,
} from '../../permissions';
import { PAYMENT_STATUS_COLORS, STATUS_COLORS } from '../../constants';
import { formatContactNumberForWhatsApp } from '../../fileUtils';
import { ClientStatusCardProps } from './cardTypes';
import { PermissionGate } from '@/components/PermissionGate';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import {
  PAYMENT_STATUS_OPTIONS,
  ORDER_STATUS_OPTIONS,
  buildShippingOptions,
} from '../../selectOptions';

const ClientStatusCard: React.FC<ClientStatusCardProps> = ({
  isEditMode, role, status, customerPaymentStatus, client, contactNo,
  organizationContact, partDelivery, isHighPriority, orderDate,
  isAdditionalInfoOpen, onAdditionalInfoToggle, onTextChange,
  onStatusSelectChange,
  onEditCustomer,
  shippingAddresses = [],
  selectedShippingAddress = 'Ask for client',
  onShippingAddressChange,
  onPartDeliveryChange,
  onHighPriorityChange,
  onPaymentStatusChange,
  canEditClient,
  canEditContact,
  canEditPaymentStatus,
  canEditPartDelivery,
  canEditHighPriority,
  canEditStatusSelect,
  deoNo,
  onShowMessage,
}: ClientStatusCardProps) => {
  const [isTriggeringReview, setIsTriggeringReview] = useState(false);

  const handleAskForReview = async () => {
    if (!deoNo) {
      onShowMessage?.({ type: 'error', text: 'DEO Number is missing' });
      return;
    }

    setIsTriggeringReview(true);
    try {
      const response = await ordersApi.triggerCompletedNotification(deoNo, 'client');
      if (response.success) {
        onShowMessage?.({
          type: 'success',
          text: 'Review request notification sent successfully to client!',
        });
      } else {
        onShowMessage?.({
          type: 'error',
          text: 'Failed to send review request notification.',
        });
      }
    } catch (error: any) {
      onShowMessage?.({
        type: 'error',
        text: error?.message || 'Error triggering review notification',
      });
    } finally {
      setIsTriggeringReview(false);
    }
  };

  const showEditClient = isEditMode && canEditClient;
  const showEditContact = isEditMode && canEditContact;
  const showEditPaymentStatus = isEditMode && canEditPaymentStatus;
  const showEditPartDelivery = isEditMode && canEditPartDelivery;
  const showEditHighPriority = isEditMode && canEditHighPriority;
  const showEditStatusSelect = isEditMode && canEditStatusSelect;

  return (
    <div className="bg-white dark:bg-gray-900 p-4 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 space-y-3">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3 border-b pb-2">
        Client & Status
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Client */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label htmlFor="client" className="font-medium flex items-center gap-1 text-sm">
              <UserIcon className="w-4 h-4 text-gray-500" /> Client:
            </Label>
            {/* Edit customer button — permission gated */}
            <PermissionGate module="orders" field="client-edit">
              {showEditClient && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onEditCustomer}
                  className="h-6 px-2 rounded-md text-[10px] font-semibold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30"
                >
                  <Edit2 className="w-3 h-3 mr-0.5" /> Edit
                </Button>
              )}
            </PermissionGate>
          </div>
          {showEditClient ? (
            <Input id="client" value={client || ''} onChange={onTextChange} className="w-full h-9" />
          ) : (
            <span className="text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 text-sm">
              {client}
            </span>
          )}

          {/* Ask For Review Button */}
          {deoNo && (
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAskForReview}
                disabled={isTriggeringReview}
                className="h-8 px-3 text-xs font-semibold text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {isTriggeringReview ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600 dark:text-amber-400" />
                ) : (
                  <UserStarIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                )}
                <span>{isTriggeringReview ? 'SENDING...' : 'ASK FOR REVIEW'}</span>
              </Button>
            </div>
          )}
        </div>

        {/* Shipping Address — permission gated */}
        <PermissionGate module="orders" field="shipping-address">
          {isEditMode && shippingAddresses.length > 0 && (
            <div className="space-y-1">
              <Label className="font-medium flex items-center gap-1 text-sm">
                <MapPin className="w-4 h-4 text-gray-500" /> Shipping Address:
              </Label>
              <SelectDropdown
                options={buildShippingOptions(shippingAddresses)}
                value={selectedShippingAddress}
                onValueChange={(v) => onShippingAddressChange?.(v)}
                placeholder="Select shipping address"
                triggerClassName="w-full h-9"
                contentClassName="z-[9050]"
              />
            </div>
          )}
        </PermissionGate>

        {/* Contact */}
        <div className="space-y-1">
          <Label htmlFor="contactNo" className="font-medium flex items-center gap-1 text-sm">
            <Phone className="w-4 h-4 text-gray-500" /> Contact:
          </Label>
          {showEditContact ? (
            <>
              <Input
                id="contactNo"
                value={contactNo || ''}
                onChange={onTextChange}
                type="tel"
                maxLength={10}
                className="w-full h-9"
              />
              {contactNo && (
                <div className="flex gap-2 mt-1">
                  <Button variant="outline" size="sm" onClick={() => window.open(`tel:${contactNo}`, '_blank')} className="flex-1 h-8">
                    <Phone className="w-3 h-3 mr-1" /> Call
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => window.open(`https://wa.me/${formatContactNumberForWhatsApp(contactNo)}`, '_blank')} className="flex-1 text-green-600 border-green-300 hover:bg-green-50 h-8">
                    <MessageCircle className="w-3 h-3 mr-1" /> WhatsApp
                  </Button>
                </div>
              )}
            </>
          ) : (
            <>
              <span className="text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 text-sm">
                {contactNo || 'N/A'}
              </span>
              {contactNo && (
                <div className="flex gap-2 mt-1">
                  <Button variant="outline" size="sm" onClick={() => window.open(`tel:${contactNo}`, '_blank')} className="flex-1 h-8">
                    <Phone className="w-3 h-3 mr-1" /> Call
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => window.open(`https://wa.me/${formatContactNumberForWhatsApp(contactNo)}`, '_blank')} className="flex-1 text-green-600 border-green-300 hover:bg-green-50 h-8">
                    <MessageCircle className="w-3 h-3 mr-1" /> WhatsApp
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Org Contact — permission gated */}
        <PermissionGate module="orders" field="org-contact">
          <div className="space-y-1">
            <Label className="font-medium flex items-center gap-1 text-sm">
              <UserIcon className="w-4 h-4 text-gray-500" /> Org. Contact:
            </Label>
            <span className="text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 text-sm">
              {organizationContact || 'N/A'}
            </span>
          </div>
        </PermissionGate>

        {/* Part Delivery — permission gated */}
        <PermissionGate module="orders" field="part-delivery">
          <div className="space-y-1">
            <Label htmlFor="partDelivery" className="font-medium flex items-center gap-1 text-sm">
              <Package className="w-4 h-4 text-gray-500" /> Part Delivery:
            </Label>
            {showEditPartDelivery ? (
              <div className="flex items-center space-x-2 h-[36px]">
                <Checkbox
                  id="partDelivery"
                  checked={partDelivery || false}
                  onCheckedChange={onPartDeliveryChange}
                />
                <Label htmlFor="partDelivery" className="font-normal text-sm">Enable Part Delivery</Label>
              </div>
            ) : (
              <span className="text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 h-[36px] flex items-center text-sm">
                {partDelivery ? 'Yes' : 'No'}
              </span>
            )}
          </div>
        </PermissionGate>
      </div>

      {/* Collapsible section for non-ops */}
      {isOperations(role) ? (
        <div className="pt-3 border-t dark:border-gray-700">
          <div className="flex justify-between items-center cursor-pointer" onClick={onAdditionalInfoToggle}>
            <h4 className="font-semibold text-gray-800 dark:text-white text-sm">Additional Info</h4>
            {isAdditionalInfoOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
          <div className={`transition-all duration-300 ease-in-out overflow-hidden ${isAdditionalInfoOpen ? 'max-h-screen mt-3' : 'max-h-0'}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="font-medium flex items-center gap-1 text-sm">
                  <Calendar className="w-4 h-4 text-gray-500" /> Order Date:
                </Label>
                <span className="text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 text-sm">
                  {orderDate || 'N/A'}
                </span>
              </div>
              <div className="space-y-1">
                <Label htmlFor="isHighPriority" className="font-medium flex items-center gap-1 text-sm">
                  <Zap className="w-4 h-4 text-gray-500" /> High Priority:
                </Label>
                {showEditHighPriority ? (
                  <div className="flex items-center space-x-2 h-[36px]">
                    <Switch
                      id="isHighPriority"
                      checked={isHighPriority || false}
                      onCheckedChange={onHighPriorityChange}
                    />
                    <Label htmlFor="isHighPriority" className="font-normal text-sm">
                      {isHighPriority ? 'Enabled' : 'Disabled'}
                    </Label>
                  </div>
                ) : (
                  <span className={`text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 h-[36px] flex items-center text-sm ${isHighPriority ? 'text-red-500 font-bold' : ''}`}>
                    {isHighPriority ? 'Yes' : 'No'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t dark:border-gray-700">
          <div className="space-y-1">
            <Label className="font-medium flex items-center gap-1 text-sm">
              <Calendar className="w-4 h-4 text-gray-500" /> Order Date:
            </Label>
            <span className="text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 text-sm">
              {orderDate || 'N/A'}
            </span>
          </div>
          <div className="space-y-1">
            <Label htmlFor="isHighPriority" className="font-medium flex items-center gap-1 text-sm">
              <Zap className="w-4 h-4 text-gray-500" /> High Priority:
            </Label>
            {showEditHighPriority ? (
              <div className="flex items-center space-x-2 h-[36px]">
                <Switch
                  id="isHighPriority"
                  checked={isHighPriority || false}
                  onCheckedChange={onHighPriorityChange}
                />
                <Label htmlFor="isHighPriority" className="font-normal text-sm">
                  {isHighPriority ? 'Enabled' : 'Disabled'}
                </Label>
              </div>
            ) : (
              <span className={`text-gray-800 dark:text-gray-200 block border p-2 rounded-md bg-gray-50 dark:bg-gray-700 h-[36px] flex items-center text-sm ${isHighPriority ? 'text-red-500 font-bold' : ''}`}>
                {isHighPriority ? 'Yes' : 'No'}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Payment Status & Order Status */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t dark:border-gray-700">
        <div className="space-y-1">
          <Label htmlFor="customerPaymentStatus" className="font-medium flex items-center gap-1 text-sm">
            <DollarSign className="w-4 h-4 text-gray-500" /> Payment:
          </Label>
          {showEditPaymentStatus ? (
            <SelectDropdown
              options={PAYMENT_STATUS_OPTIONS}
              value={customerPaymentStatus || ''}
              onValueChange={onPaymentStatusChange}
              triggerClassName="w-full h-9"
              contentClassName="z-[9050]"
              id="customerPaymentStatus"
            />
          ) : (
            <Badge
              className={`${PAYMENT_STATUS_COLORS[customerPaymentStatus ?? ''] ?? PAYMENT_STATUS_COLORS['credit-note']} font-medium p-2 text-xs`}
            >
              {customerPaymentStatus === 'new-paid'
                ? 'New - Paid'
                : customerPaymentStatus === 'new-unpaid'
                  ? 'New - Unpaid'
                  : customerPaymentStatus === 'credit-note'
                    ? 'Credit Note'
                    : 'Credit Note'}
            </Badge>
          )}
        </div>

        <div className="space-y-1">
          <Label className="font-medium flex items-center gap-1 text-sm">
            <History className="w-4 h-4 text-gray-500" /> Status:
          </Label>
          {showEditStatusSelect ? (
            <SelectDropdown
              options={ORDER_STATUS_OPTIONS}
              value={status || ''}
              onValueChange={onStatusSelectChange}
              placeholder="Select Status"
              triggerClassName="w-full h-9"
              contentClassName="z-[9050]"
            />
          ) : (
            <Badge className={`${STATUS_COLORS[status || 'Order Created']} text-white font-semibold px-2 py-1 rounded-full text-xs`}>
              {status}
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
};

export default React.memo(ClientStatusCard);
