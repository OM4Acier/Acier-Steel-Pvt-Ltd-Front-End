// app/orders/components/AskForReview.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Copy, Check, Share2, Eye, MessageCircle } from 'lucide-react';
import { UserStarIcon } from '@/components/icons/UserStarIcon';
import { formatContactNumberForWhatsApp } from '../fileUtils';

// Configurable Google review URL (replace with the actual URL)
const GOOGLE_REVIEW_URL = 'https://g.page/r/CWzUsHlORa3vEBM/review';
const REVIEW_MESSAGE = `Hi, thank you so much for trusting Acier Steel Private Limited with your order! We loved working with you. If you have a quick moment, we’d truly appreciate your feedback here: ${GOOGLE_REVIEW_URL}`;
const REVIEW_IMAGE_URL = '/images/review/acier-review-card.png';

type AskForReviewView = 'options' | 'preview';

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
  const [copied, setCopied] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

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

  const validateOrder = (): boolean => {
    if (!deoNo) {
      showMessage({ type: 'error', text: 'DEO Number is missing' });
      return false;
    }
    if (!/^\d{10}$/.test(contactNo)) {
      showMessage({ type: 'error', text: 'Contact No. must be exactly 10 digits' });
      return false;
    }
    return true;
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!validateOrder()) return;
    try {
      await navigator.clipboard.writeText(REVIEW_MESSAGE);
      setCopied(true);
      showMessage({ type: 'success', text: 'Complete message copied!' });
    } catch {
      showMessage({ type: 'error', text: 'Failed to copy message' });
    }
  };

  const handleWebShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!validateOrder()) return;
    if (!navigator.share) {
      showMessage({ type: 'info', text: 'Web Share is not supported on this browser' });
      return;
    }

    try {
      await navigator.clipboard.writeText(REVIEW_MESSAGE);
      setCopied(true);
    } catch {
      // Clipboard write is best-effort for apps that strip text alongside files
    }

    try {
      const response = await fetch(REVIEW_IMAGE_URL);
      const blob = await response.blob();
      const file = new File([blob], 'acier-review-card.png', {
        type: blob.type || 'image/png',
      });

      if (navigator.canShare?.({ files: [file] })) {
        showMessage({
          type: 'info',
          text: 'Message copied to clipboard in case the app drops text.',
        });
        await navigator.share({
          title: 'Ask for Review',
          text: REVIEW_MESSAGE,
          files: [file],
        });
      } else {
        await navigator.share({
          title: 'Ask for Review',
          text: REVIEW_MESSAGE,
        });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showMessage({ type: 'error', text: 'Failed to share message' });
      }
    }
  };

  const handleShareWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!validateOrder()) return;
    const formattedNumber = formatContactNumberForWhatsApp(contactNo);
    window.open(
      `https://wa.me/${formattedNumber}?text=${encodeURIComponent(REVIEW_MESSAGE)}`,
      '_blank'
    );
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative inline-flex items-center gap-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5"
    >
      {/* Non-interactive label */}
      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0 select-none">
        <UserStarIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        <span>Ask for Review</span>
      </div>

      {/* Always-visible horizontal icon-only action buttons */}
      <div className="flex flex-row items-center gap-1.5 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Copy message"
          title="Copy message"
          onClick={handleCopy}
          className="h-7 w-7 p-0 rounded-full flex items-center justify-center text-blue-600 border-blue-200 hover:bg-blue-50 dark:text-blue-400 dark:border-blue-800 dark:hover:bg-blue-950/50 motion-safe:transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        </Button>

        {view === 'preview' && (
          <div
            className="relative"
            onMouseEnter={() => setIsPreviewOpen(true)}
            onMouseLeave={() => setIsPreviewOpen(false)}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Preview message"
              title="Preview message"
              onFocus={() => setIsPreviewOpen(true)}
              onBlur={() => setIsPreviewOpen(false)}
              onClick={(e) => {
                e.stopPropagation();
                setIsPreviewOpen((prev) => !prev);
              }}
              className="h-7 w-7 p-0 rounded-full flex items-center justify-center text-indigo-600 border-indigo-200 hover:bg-indigo-50 dark:text-indigo-400 dark:border-indigo-800 dark:hover:bg-indigo-950/50 motion-safe:transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
            </Button>

            {isPreviewOpen && (
              <div
                role="tooltip"
                className="absolute left-full top-1/2 -translate-y-1/2 ml-2 z-[9060] w-64 p-3 rounded-xl shadow-lg border bg-popover text-popover-foreground text-xs leading-relaxed pointer-events-none"
              >
                <p className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                  Message Preview
                </p>
                <p className="break-words">{REVIEW_MESSAGE}</p>
                <img
                  src={REVIEW_IMAGE_URL}
                  alt="Review card preview"
                  className="mt-2 w-full rounded-lg border object-cover"
                />
              </div>
            )}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Share"
          title="Share"
          onClick={handleWebShare}
          className="h-7 w-7 p-0 rounded-full flex items-center justify-center text-sky-600 border-sky-200 hover:bg-sky-50 dark:text-sky-400 dark:border-sky-800 dark:hover:bg-sky-950/50 motion-safe:transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Share on WhatsApp"
          title="Share on WhatsApp"
          onClick={handleShareWhatsApp}
          className="h-7 w-7 p-0 rounded-full flex items-center justify-center text-green-600 border-green-200 hover:bg-green-50 dark:text-green-400 dark:border-green-800 dark:hover:bg-green-950/50 motion-safe:transition-colors"
        >
          <MessageCircle className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
};

export default React.memo(AskForReview);
