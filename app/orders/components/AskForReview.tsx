// app/orders/components/AskForReview.tsx
'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Copy, Share2, Maximize, X } from 'lucide-react';
import { UserStarIcon } from '@/components/icons/UserStarIcon';

// Configurable Google review URL (replace with the actual URL)
const GOOGLE_REVIEW_URL = '<google review url>';
const REVIEW_MESSAGE = `Hi , thank you for your business! Leave a review here: ${GOOGLE_REVIEW_URL}`;

const REVIEW_IMAGE_URL = '/images/review/acier-review-card.png';

type AskForReviewView = 'options' | 'preview';

interface ReviewAction {
  icon: React.ReactElement;
  label: string;
  onClick: () => void;
  className?: string;
}

interface AskForReviewProps {
  deoNo: string;
  contactNo: string;
  /** 'options' = Copy + WhatsApp (OrderCard); 'preview' = Copy + Preview + WhatsApp (ClientStatusCard) */
  view?: AskForReviewView;
  onShowMessage?: (message: {
    type: 'success' | 'error' | 'info' | 'warning';
    text: string;
  }) => void;
}

export const AskForReview: React.FC<AskForReviewProps> = ({
  deoNo,
  contactNo,
  view = 'options',
  onShowMessage,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const showMessage = (msg: {
    type: 'success' | 'error' | 'info' | 'warning';
    text: string;
  }) => {
    if (onShowMessage) {
      onShowMessage(msg);
    } else {
      if (msg.type === 'success') toast.success(msg.text);
      else if (msg.type === 'error') toast.error(msg.text);
      else if (msg.type === 'warning') toast.warning(msg.text);
      else toast(msg.text);
    }
  };

  const handleOpen = () => {
    if (!deoNo) {
      showMessage({ type: 'error', text: 'DEO Number is missing' });
      return;
    }
    if (!/^\d{10}$/.test(contactNo)) {
      showMessage({ type: 'error', text: 'Contact No. must be exactly 10 digits' });
      return;
    }
    setIsOpen((prev) => !prev);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(REVIEW_MESSAGE);
      showMessage({ type: 'success', text: 'Complete message copied!' });
    } catch {
      showMessage({ type: 'error', text: 'Failed to copy message' });
    }
    setIsOpen(false);
  };

  const handlePreview = () => {
    window.open(REVIEW_IMAGE_URL, '_blank');
    setIsOpen(false);
  };

  const handleShareWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(REVIEW_MESSAGE)}`, '_blank');
    setIsOpen(false);
  };

  const actions: ReviewAction[] =
    view === 'preview'
      ? [
          {
            icon: <Copy className="w-3.5 h-3.5" />,
            label: 'Copy message',
            onClick: handleCopy,
            className: 'text-blue-600 border-blue-200 dark:text-blue-400 dark:border-blue-800',
          },
          {
            icon: <Maximize className="w-3.5 h-3.5" />,
            label: 'Preview',
            onClick: handlePreview,
            className: 'text-indigo-600 border-indigo-200 dark:text-indigo-400 dark:border-indigo-800',
          },
          {
            icon: <Share2 className="w-3.5 h-3.5" />,
            label: 'WhatsApp',
            onClick: handleShareWhatsApp,
            className: 'text-green-600 border-green-200 dark:text-green-400 dark:border-green-800',
          },
        ]
      : [
          {
            icon: <Copy className="w-3.5 h-3.5" />,
            label: 'Copy message',
            onClick: handleCopy,
            className: 'text-blue-600 border-blue-200 dark:text-blue-400 dark:border-blue-800',
          },
          {
            icon: <Share2 className="w-3.5 h-3.5" />,
            label: 'WhatsApp',
            onClick: handleShareWhatsApp,
            className: 'text-green-600 border-green-200 dark:text-green-400 dark:border-green-800',
          },
        ];

  return (
    <div className="relative inline-flex flex-col items-center" style={{ zIndex: 9050 }}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleOpen}
        className={`h-8 w-8 p-0 rounded-full flex items-center justify-center gap-0 transition-all duration-300 ${
          isOpen
            ? 'rotate-90 bg-amber-100 dark:bg-amber-900 border-amber-200 dark:border-amber-700'
            : 'text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40'
        }`}
      >
        {isOpen ? (
          <X className="w-4 h-4 text-amber-600 dark:text-amber-400" />
        ) : (
          <UserStarIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
        )}
      </Button>

      {isOpen && (
        <div className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 mb-1 flex flex-col gap-1.5">
          {actions.map((action, i) => (
            <Button
              key={i}
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                action.onClick();
              }}
              className={`w-auto h-7 px-2 text-[11px] font-medium rounded-full transition-all duration-200 ${action.className}`}
              style={{
                opacity: isOpen ? 1 : 0,
                transform: isOpen ? 'translateY(0)' : 'translateY(10px)',
                transition: `all 200ms ease-out ${i * 70}ms`,
              }}
            >
              {action.icon} <span className="hidden sm:inline">{action.label}</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};

export default React.memo(AskForReview);
