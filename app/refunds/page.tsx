'use client';

import { Suspense, useState, useEffect, useMemo } from 'react';
import { refundsApi } from '@/lib/api/endpoints/refunds';
import { useSession } from '@/hooks/useSession';
import { useCanDo } from '@/hooks/useCanDo';
import type {
  CreateRefundInput,
  RefundAction,
  RefundPermissions,
  RefundRequest,
} from '@/types/refunds.types';
import {
  RefundRequestsTable,
  RefundTransitionForm,
  RefundPermissionIndicator,
  RefundFormDialog,
} from '@/components/refunds';
import { Loader2, Shield, AlertCircle, Leaf, Recycle, TrendingUp } from 'lucide-react';
import { NavbarExtension } from '@/context/NavbarExtensionContext';
import { NavButton } from '@/components/NavButton';

export default function RefundsPage() {
  useSession();
  const [refunds, setRefunds] = useState<RefundRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTransition, setShowTransition] = useState(false);
  const [showFormDialog, setShowFormDialog] = useState(false);
  const [selectedRefund, setSelectedRefund] = useState<RefundRequest | null>(null);

  // Use the shared authorization hook that combines role + individual grants
  const canCreate = useCanDo('refunds:create');
  const canEdit = useCanDo('refunds:edit');
  const canValidate = useCanDo('refunds:validate');
  const canApprove = useCanDo('refunds:approve');
  const canComplete = useCanDo('refunds:complete');

  const permissions = useMemo<RefundPermissions>(
    () => ({
      canCreate,
      canEdit,
      canValidate,
      canApprove,
      canComplete,
    }),
    [canCreate, canEdit, canValidate, canApprove, canComplete],
  );

  async function loadData(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await refundsApi.getQueues();
      if (res?.success && Array.isArray(res.data?.items?.items)) {
        setRefunds(res.data.items.items);
        setError(null);
      }
    } catch (err) {
      setError('Failed to load refund requests');
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleTransitionSubmit(action: RefundAction, reason?: string) {
    if (!selectedRefund) return;

    const res = await refundsApi.transition(
      selectedRefund.id,
      action,
      selectedRefund.version,
      reason,
    );
    if (res?.data?.request) {
      setRefunds((prev) =>
        prev.map((r) =>
          r.id === selectedRefund.id
            ? { ...r, status: res.data.request.status, version: res.data.request.version }
            : r,
        ),
      );
    }
  }

  async function handleFormSubmit(values: CreateRefundInput) {
    if (selectedRefund) {
      const res = await refundsApi.update(selectedRefund.id, {
        ...values,
        version: selectedRefund.version,
      });
      if (res?.data?.request) {
        setRefunds((prev) =>
          prev.map((r) => (r.id === selectedRefund.id ? res.data.request : r)),
        );
      }
    } else {
      const res = await refundsApi.create(values);
      if (res?.data?.request) {
        setRefunds((prev) => [res.data.request, ...prev]);
      }
    }
  }

  const stats = useMemo(() => ({
    total: refunds.length,
    submitted: refunds.filter((r) => r.status === 'Submitted').length,
    validated: refunds.filter((r) => r.status === 'Validated').length,
    approved: refunds.filter((r) => r.status === 'Approved').length,
    refunded: refunds.filter((r) => r.status === 'Refunded').length,
    returned: refunds.filter((r) => r.status === 'Returned').length,
    rejected: refunds.filter((r) => r.status === 'Rejected').length,
  }), [refunds]);

  if (loading) {
    return (
      <div className="min-h-screen p-8 text-center bg-background">
        <div className="relative inline-flex items-center justify-center mb-6">
          <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl animate-pulse" />
          <Loader2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400 animate-spin relative z-10" />
        </div>
        <p className="text-muted-foreground text-lg">Loading refund requests…</p>
        <p className="text-xs text-muted-foreground/60 mt-2 flex items-center justify-center gap-1.5">
          <Leaf className="w-3 h-3 text-emerald-500" />
          <span>Paperless • Digital-first • Eco-conscious</span>
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen p-8 bg-card/50 backdrop-blur-sm flex items-center justify-center">
        <div className="max-w-md text-center glass rounded-2xl p-8 border border-border/30">
          <div className="relative inline-flex items-center justify-center mb-4">
            <div className="absolute inset-0 rounded-full bg-destructive/20 blur-xl" />
            <AlertCircle className="w-12 h-12 text-destructive relative z-10" />
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">Unable to Load</h1>
          <p className="text-muted-foreground mb-6">{error}</p>
          <button
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition-colors"
          >
            <Leaf className="w-4 h-4" />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      {/* Eco ambient backdrop */}
      <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-emerald-500/5 blur-3xl dark:bg-emerald-500/3" />
        <div className="absolute bottom-0 left-0 w-72 h-72 rounded-full bg-teal-500/5 blur-3xl dark:bg-teal-500/3" />
      </div>

      <header className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 relative z-10">
        <div className="flex items-center gap-3">
          <div className="relative p-2.5 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/25">
            <Shield className="w-6 h-6 text-white" />
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-400 flex items-center justify-center">
              <Leaf className="w-3 h-3 text-white" />
            </span>
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">Refunds Management</h1>
            <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
              <Recycle className="w-3.5 h-3.5 text-emerald-500" />
              <span>Digital workflow — zero paper, zero waste</span>
            </p>
          </div>
        </div>
      </header>

      <NavbarExtension>
        <div className="flex items-center gap-2">
          <NavButton
            type="refresh"
            text={refreshing ? 'Refreshing…' : 'Refresh'}
            isLoading={refreshing}
            disabled={refreshing}
            onClick={() => loadData(true)}
          />
          {permissions.canCreate && (
            <NavButton
              type="add"
              text="New Refund"
              onClick={() => {
                setSelectedRefund(null);
                setShowFormDialog(true);
              }}
            />
          )}
        </div>
      </NavbarExtension>

      <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto mb-6">
        <RefundPermissionIndicator permissions={permissions} />
      </div>

      {/* Stats Grid - Eco Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8 relative z-10">
        <EcoStatCard
          label="Total Requests"
          value={stats.total}
          icon={Leaf}
          trend="neutral"
          accent="emerald"
        />
        <EcoStatCard
          label="Submitted"
          value={stats.submitted}
          icon={TrendingUp}
          trend="neutral"
          accent="blue"
        />
        <EcoStatCard
          label="In Progress"
          value={stats.validated + stats.approved}
          icon={Recycle}
          trend="up"
          accent="amber"
        />
        <EcoStatCard
          label="Completed"
          value={stats.refunded}
          icon={Shield}
          trend="up"
          accent="green"
        />
      </div>

      {/* Secondary stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-8 relative z-10">
        <MiniStatCard label="Returned" value={stats.returned} accent="amber" />
        <MiniStatCard label="Rejected" value={stats.rejected} accent="red" />
        <MiniStatCard label="Success Rate" value={`${stats.total > 0 ? Math.round((stats.refunded / stats.total) * 100) : 0}%`} accent="emerald" />
      </div>

      {/* Main Table Section */}
      <section className="glass-strong rounded-2xl p-6 border border-border/30 relative z-10">
        <Suspense
          fallback={
            <div className="h-96 flex items-center justify-center">
              <div className="relative">
                <Loader2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 animate-spin" />
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-xs text-muted-foreground flex items-center gap-1">
                  <Leaf className="w-3 h-3" />
                  Loading table data…
                </span>
              </div>
            </div>
          }
        >
          <RefundRequestsTable
            refunds={refunds}
            permissions={permissions}
            onTransition={(refund) => {
              setSelectedRefund(refund);
              setShowTransition(true);
            }}
            onEdit={(refund) => {
              setSelectedRefund(refund);
              setShowFormDialog(true);
            }}
          />
        </Suspense>
      </section>

      {showTransition && selectedRefund && (
        <RefundTransitionForm
          refund={selectedRefund}
          permissions={permissions}
          onSubmit={handleTransitionSubmit}
          onClose={() => {
            setShowTransition(false);
            setSelectedRefund(null);
          }}
        />
      )}

      {showFormDialog && (
        <RefundFormDialog
          refund={selectedRefund}
          onSubmit={handleFormSubmit}
          onClose={() => {
            setShowFormDialog(false);
            setSelectedRefund(null);
          }}
        />
      )}
    </div>
  );
}

/* ──────────────────────────────────────────────
   Eco Stat Card — glassmorphism with nature accents
   ────────────────────────────────────────────── */
interface EcoStatCardProps {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ className?: string }>;
  trend: 'up' | 'down' | 'neutral';
  accent: 'emerald' | 'teal' | 'green' | 'amber' | 'blue' | 'red';
}

function EcoStatCard({ label, value, icon: Icon, trend, accent }: EcoStatCardProps) {
  const accentMap = {
    emerald: 'from-emerald-500 to-teal-600',
    teal: 'from-teal-500 to-cyan-600',
    green: 'from-green-500 to-emerald-600',
    amber: 'from-amber-500 to-orange-600',
    blue: 'from-blue-500 to-indigo-600',
    red: 'from-red-500 to-rose-600',
  };

  const trendIcon = trend === 'up' ? '↗' : trend === 'down' ? '↘' : '—';
  const trendColor = trend === 'up' ? 'text-emerald-600 dark:text-emerald-400' : trend === 'down' ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground/50';

  return (
    <div className="glass rounded-2xl p-5 border border-border/30 relative overflow-hidden group">
      <div className={`absolute inset-0 bg-gradient-to-br ${accentMap[accent]}/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500`} />
      <div className="relative flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5">{label}</p>
          <p className="text-2xl md:text-3xl font-bold text-foreground truncate">{value}</p>
        </div>
        <div className={`p-3 rounded-xl bg-gradient-to-br ${accentMap[accent]} text-white shadow-lg shadow-emerald-500/20 flex-shrink-0 ml-3`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between pt-3 border-t border-border/20">
        <span className={`text-xs font-medium ${trendColor} flex items-center gap-1`}>
          <span aria-hidden="true">{trendIcon}</span>
          {trend !== 'neutral' && 'vs last period'}
        </span>
        <Leaf className="w-3.5 h-3.5 text-emerald-500/50 group-hover:text-emerald-500 transition-colors" />
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────
   Mini Stat Card — compact eco indicator
   ────────────────────────────────────────────── */
interface MiniStatCardProps {
  label: string;
  value: number | string;
  accent: 'emerald' | 'amber' | 'red' | 'green';
}

function MiniStatCard({ label, value, accent }: MiniStatCardProps) {
  const accentMap = {
    emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    red: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20',
    green: 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20',
  };

  return (
    <div className={`glass rounded-xl p-4 border ${accentMap[accent]}`}>
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}