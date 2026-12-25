import React, { useState } from 'react';
import {
  Dialog,
  DialogTrigger,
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
import { cn } from '@/lib/utils';
import { TrendingUp, XCircle, Leaf, Sparkles, ArrowRight, AlertCircle } from 'lucide-react';
import type { RefundRequest, RefundAction, RefundPermissions } from '@/types/refunds.types';
import { getAllowedTransitionRules } from '@/lib/refunds/state-machine';
import { useUsersMap } from '@/hooks/useUsersMap';

export interface RefundTransitionFormProps {
  refund: RefundRequest;
  permissions: RefundPermissions;
  onSubmit: (action: RefundAction, reason?: string) => Promise<void> | void;
  onClose: () => void;
}

const transitionSchema = z.object({
  action: z.enum(['validate', 'return', 'reject', 'approve', 'complete', 'resubmit']),
  reason: z.string().optional(),
  version: z.number().int().positive(),
});

type TransitionFormValues = z.infer<typeof transitionSchema>;

const actionConfig: Record<
  RefundAction,
  {
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    selectedCard: string;
    selectedIcon: string;
    idleIcon: string;
  }
> = {
  validate: {
    label: 'Validate',
    description: 'Move to Validated — initial review passed',
    icon: Leaf,
    selectedCard: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 shadow-lg shadow-emerald-500/10',
    selectedIcon: 'bg-emerald-500 text-white',
    idleIcon: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  },
  return: {
    label: 'Return',
    description: 'Move to Returned — needs more information',
    icon: ArrowRight,
    selectedCard: 'border-amber-500 bg-amber-50 dark:bg-amber-900/20 shadow-lg shadow-amber-500/10',
    selectedIcon: 'bg-amber-500 text-white',
    idleIcon: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
  },
  reject: {
    label: 'Reject',
    description: 'Move to Rejected — not eligible',
    icon: XCircle,
    selectedCard: 'border-red-500 bg-red-50 dark:bg-red-900/20 shadow-lg shadow-red-500/10',
    selectedIcon: 'bg-red-500 text-white',
    idleIcon: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
  },
  approve: {
    label: 'Approve',
    description: 'Move to Approved — ready for processing',
    icon: Sparkles,
    selectedCard: 'border-green-500 bg-green-50 dark:bg-green-900/20 shadow-lg shadow-green-500/10',
    selectedIcon: 'bg-green-500 text-white',
    idleIcon: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
  },
  complete: {
    label: 'Complete',
    description: 'Move to Refunded — money returned to customer',
    icon: TrendingUp,
    selectedCard: 'border-teal-500 bg-teal-50 dark:bg-teal-900/20 shadow-lg shadow-teal-500/10',
    selectedIcon: 'bg-teal-500 text-white',
    idleIcon: 'bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-400',
  },
  resubmit: {
    label: 'Resubmit',
    description: 'Move from Returned to Submitted — re-review',
    icon: Leaf,
    selectedCard: 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 shadow-lg shadow-blue-500/10',
    selectedIcon: 'bg-blue-500 text-white',
    idleIcon: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
  },
};

export const RefundTransitionForm: React.FC<RefundTransitionFormProps> = ({
  refund,
  permissions,
  onSubmit,
  onClose,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { getUserName } = useUsersMap();

  const allowedRules = getAllowedTransitionRules(refund.status, permissions);
  const defaultAction = allowedRules[0]?.action ?? 'validate';

  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<TransitionFormValues>({
    resolver: zodResolver(transitionSchema),
    defaultValues: {
      action: defaultAction,
      reason: '',
      version: refund.version,
    },
  });

  const selectedAction = watch('action');
  const selectedRule = allowedRules.find((r) => r.action === selectedAction);

  const onSubmitForm = handleSubmit(async (data) => {
    if (selectedRule?.requiresReason && !data.reason?.trim()) {
      setError('A reason is required for this action.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await onSubmit(data.action, data.reason);
      reset();
      onClose();
    } catch (err) {
      setError('Transition failed. Please check your permissions and try again.');
      console.error('Transition error:', err);
    } finally {
      setIsSubmitting(false);
    }
  });

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogTrigger asChild>
        <Button
          variant="link"
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          aria-label="Close transition modal"
        >
          <XCircle className="h-4 w-4" />
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg glass-strong border border-border/30">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600">
              <Leaf className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-xl font-bold">Transition Refund: {refund.customerName}</DialogTitle>
              {refund.createdBy && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  Created by {getUserName(refund.createdBy)}
                </p>
              )}
            </div>
          </div>
          <DialogDescription className="text-muted-foreground">
            Select a workflow action and provide a reason if required
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmitForm} className="space-y-5 pt-2">
          {/* Action Selection with Eco Cards */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-3">Action</label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Select transition action">
              {allowedRules.map((rule) => {
                const cfg = actionConfig[rule.action];
                const value = rule.action;
                return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selectedAction === value}
                  onClick={() => setValue('action', value as RefundAction, { shouldValidate: true })}
                  className={cn(
                    'relative p-3 rounded-xl border-2 transition-all text-left',
                    selectedAction === value
                      ? cfg.selectedCard
                      : 'border-border/30 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/10'
                  )}
                >
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      'p-2 rounded-lg flex-shrink-0',
                      selectedAction === value ? cfg.selectedIcon : cfg.idleIcon
                    )}>
                      <cfg.icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-foreground truncate">{cfg.label}</p>
                      <p className="text-xs text-muted-foreground truncate">{cfg.description}</p>
                    </div>
                  </div>
                  {selectedAction === value && (
                    <div className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center">
                      <Leaf className="w-3 h-3 text-white" />
                    </div>
                  )}
                </button>
                );
              })}
            </div>
            {errors.action && (
              <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5" />
                {errors.action.message}
              </p>
            )}
          </div>

          {/* Reason Field */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              Reason <span className="text-emerald-600">(optional)</span>
            </label>
            <Textarea
              {...register('reason')}
              placeholder="Explain the reason for this transition…"
              rows={3}
              className="border-border/30 focus:border-emerald-500 focus:ring-emerald-500/20"
            />
            {errors.reason && (
              <p className="mt-1.5 text-sm text-red-600 dark:text-red-400 flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5" />
                {errors.reason.message}
              </p>
            )}
          </div>

          <Input
            type="hidden"
            {...register('version')}
            defaultValue={refund.version}
            className="hidden"
          />

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}

          <DialogFooter className="flex justify-end gap-3 pt-4 border-t border-border/30">
            <Button
              type="button"
              onClick={onClose}
              variant="outline"
              className="flex-1 flex items-center justify-center gap-2 border-border/30 hover:border-emerald-300 dark:hover:border-emerald-700"
            >
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 active:scale-[0.98] transition-all"
            >
              {isSubmitting ? (
                <>
                  <TrendingUp className="h-4 w-4 animate-spin" />
                  Processing…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Execute Transition
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
