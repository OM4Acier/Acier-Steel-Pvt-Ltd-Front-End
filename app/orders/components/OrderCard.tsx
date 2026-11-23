// components/OrderCard.tsx - Individual Order Card Component

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { UserStarIcon } from '@/components/icons/UserStarIcon';
import { ordersApi } from '@/lib/api/endpoints/ordersApi';
import {
  User as UserIcon,
  Phone,
  Clock,
  CheckCircle,
  Package,
  Truck,
  XCircle,
  Zap, // Added Zap icon for High Priority
  AlertCircle, // Added AlertCircle for unpaid status
  Loader2,
} from 'lucide-react';

import { Order, TransportProvider, CustomerPaymentStatus } from '../types';

export interface PaymentBadgeProps {
  status?: CustomerPaymentStatus | string;
  className?: string;
}

/**
 * Reusable Payment Badge component (Simplified to English only)
 * Renders PAID (emerald) or UNPAID (amber, pulsing) status badges.
 */

export const PaymentBadge: React.FC<PaymentBadgeProps> = ({ status, className = '' }) => {
  if (status === CustomerPaymentStatus.NEW_UNPAID) {
    return (
      <span className={`${className} payment-badge payment-badge--unpaid`}>
        <span className="payment-badge__dot payment-badge__dot--unpaid" aria-hidden="true" />
        <span>UNPAID</span>
      </span>
    );
  }

  if (status === CustomerPaymentStatus.NEW_PAID) {
    return (
      <span className={`${className} payment-badge payment-badge--paid `}>
        <span className="payment-badge__dot payment-badge__dot--paid" aria-hidden="true" />
        <span>FULL PAID</span>
      </span>
    );
  }

  return null;
};

const TRANSPORT_STYLES: Record<TransportProvider, { label: string; tagColor: string; badgeClass: string; borderClass: string }> = {
  porter: {
    label: 'Porter',
    tagColor: 'bg-violet-600',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300',
    borderClass: 'border-0 border-violet-500 shadow-lg shadow-violet-500/30',
  },
  client: {
    label: 'Client Transport',
    tagColor: 'bg-blue-600',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300',
    borderClass: 'border-0 border-blue-500 shadow-lg shadow-blue-500/30',
  },
  own: {
    label: 'Own Transport',
    tagColor: 'bg-emerald-600',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
    borderClass: 'border-0 border-emerald-500 shadow-lg shadow-emerald-500/30',
  },
};

interface OrderCardProps {
  order: Order;
  setSelectedOrder: (order: Order | null) => void;
  statusColors: Record<string, string>;
  statusIcons: Record<string, React.ReactElement>;
  userRole?: string;
}

export const OrderCard: React.FC<OrderCardProps> = ({
  order,
  setSelectedOrder,
  statusColors,
  statusIcons,
  userRole,
}) => {
  // Apply visual indication for High Priority, Payment Status, and transport
  const transportProvider = order?.details?.transportProvider;
  const transportStyle = transportProvider ? TRANSPORT_STYLES[transportProvider] : null;

  const [isTriggeringReview, setIsTriggeringReview] = useState(false);

  const handleAskForReview = async () => {
    if (!order.deoNo) {
      toast.error('DEO Number is missing');
      return;
    }

    setIsTriggeringReview(true);
    try {
      const response = await ordersApi.triggerCompletedNotification(order.deoNo, 'client');
      if (response.success) {
        toast.success('Review request notification sent successfully to client!');
      } else {
        toast.error('Failed to send review request notification.');
      }
    } catch (error: any) {
      toast.error(error?.message || 'Error triggering review notification');
    } finally {
      setIsTriggeringReview(false);
    }
  };

  const isUnpaid = order?.customerPaymentStatus === CustomerPaymentStatus.NEW_UNPAID;

  const cardStatusStyle = order.isHighPriority
    ? 'border-2 border-red-500 shadow-xl shadow-red-500/40'
    : isUnpaid
      ? 'border-2 border-amber-500 shadow-lg shadow-amber-500/30'
      : transportStyle
        ? transportStyle.borderClass
        : 'border border-gray-300 dark:border-gray-600 hover:shadow-md';

  return (
    <Card
      onClick={() => setSelectedOrder(order)}
      // Card BG is set to dark:bg-gray-900 (slightly darker than content for separation)
      className={`relative cursor-pointer transition-all duration-300 transform hover:-translate-y-1 rounded-xl overflow-hidden min-w-[280px] bg-white dark:bg-gray-900 ${cardStatusStyle}`}
    >
      {/* Transport tag - Clean & Minimal 
      {transportStyle && (
        <div className="absolute top-0 right-0 z-20">
          <div className={`text-white text-[10px] font-medium uppercase tracking-wide px-3 py-1 rounded-bl-xl shadow-sm ${transportStyle.tagColor}`}>
            {transportStyle.label}
          </div>
        </div>
      )}*/}

      {/* HEADER SECTION: Status (Left) and Badges (Right) */}
      <CardHeader
        className={`p-4 ${statusColors[order.status || 'Order Created']
          } text-white text-lg font-semibold flex items-center justify-between`}
      >
        {/* Left Side: Status Icon and Text (Modified for truncation) */}
        <div className="flex items-center min-w-0">
          {statusIcons[order.status || 'Order Created']}
          <span className="truncate">{order.status}</span>
        </div>

        {/* Right Side: Badges Group (Optimized with flex-shrink-0 and flipped order) */}
        <div className="flex items-center gap-2 flex-shrink-0">

          {/* Payment Status Badge - Reusable (Simplified to English only) */}
          <PaymentBadge status={order?.customerPaymentStatus} className="text-[12px] px-3 py-2 rounded-full" />

          {/* DEO No. Badge (Standard Badge) - Now positioned first */}
          <Badge className="bg-white text-black font-bold  text-sm px-3 py-1 rounded-full shadow-md">
            {order.deoNo}
          </Badge>

          {/* High Priority Pill (Custom styling for high impact) - Now positioned second */}
          {order.isHighPriority && (
            <span
              className="text-[10px] uppercase tracking-widest rounded-full px-3 py-1 shadow-xl transition-transform duration-300 transform hover:scale-[1.03] flex items-center 
              bg-red-600 text-white shadow-red-500/50 dark:bg-red-700 dark:shadow-red-700/70"
            >
              <Zap className="w-3 h-3 mr-1 fill-white" /> {/* Replaced 🔥 with Zap icon */}
              HIGH PRIORITY
            </span>
          )}
        </div>
      </CardHeader>

      {/* CONTENT SECTION: Optimized for Dark Theme (Lighter BG, Unified Icon Color) */}
    
      <CardContent className="space-y-4 p-4 text-gray-800 dark:bg-gray-800 dark:text-gray-200">
        {/* Transport Badge */}
        {transportStyle && (
          <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium ${transportStyle.badgeClass}`}>
            <Truck className="h-4 w-4" />
            <span>
              {transportStyle.label}
              {order?.details?.transportProviderName ? ` - ${order.details.transportProviderName}` : ''}
            </span>
          </div>
        )}

        {/* Client + Contact */}
        <div className="space-y-3">
          <div className="flex items-center text-base">
            <UserIcon className="mr-3 h-5 w-5 text-gray-500 dark:text-gray-400" />
            <span className="font-medium">Client:</span>
            <span className="ml-2">{order.client}</span>
          </div>

          <div className="flex items-start text-base">
            <Phone className="mr-3 mt-0.5 h-5 w-5 flex-shrink-0 text-gray-500 dark:text-gray-400" />
            <div className="min-w-0">
              <span className="font-medium">Contact:</span>
              <span className="ml-2 break-words">
                {order.contactNo || "N/A"}
              </span>
            </div>
          </div>
        </div>

        {/* Ask For Review — Completed orders only */}
        {order.status === 'Completed' && order.deoNo && (
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                void handleAskForReview();
              }}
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

        {/* Payment Warning */}
        {isUnpaid && (
          <div className="flex items-center rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertCircle className="mr-3 h-5 w-5 flex-shrink-0" />

            <div className="leading-tight">
              <div className="text-xs font-semibold uppercase tracking-wider">
                Unpaid Order
              </div>

              {userRole === "operations" && (
                <div className="mt-0.5 text-sm font-medium">
                  भुगतान लंबित है
                </div>
              )}
            </div>
          </div>
        )}

      </CardContent>
      
    </Card>
  );
};


export const STATUS_ICONS: Record<string, React.ReactElement> = {
  'Order Created': <Clock className="w-4 h-4 mr-2" />,
  'Approved for Production': <CheckCircle className="w-4 h-4 mr-2" />,
  'Ready for Dispatch': <Package className="w-4 h-4 mr-2" />,
  'Dispatched and Invoiced': <Truck className="w-4 h-4 mr-2" />,
  'Completed': <CheckCircle className="w-4 h-4 mr-2" />,
  'Cancelled': <XCircle className="w-4 h-4 mr-2" />,
};
