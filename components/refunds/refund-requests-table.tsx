import React from 'react';
import { Table, TableHeader, TableRow, TableCell, TableBody } from '@/components/ui/table';
import { RefundStatusBadge } from './refund-status-badge';
import { Leaf, Recycle, User, Calendar, MoreHorizontal, Paperclip, Download, ExternalLink } from 'lucide-react';
import type { RefundRequest, RefundPermissions } from '@/types/refunds.types';
import { getAllowedTransitionRules, isEditableStatus } from '@/lib/refunds/state-machine';

export interface RefundRequestsTableProps {
  refunds: RefundRequest[];
  permissions: RefundPermissions;
  onTransition?: (refund: RefundRequest) => void;
  onEdit?: (refund: RefundRequest) => void;
}

export const RefundRequestsTable: React.FC<RefundRequestsTableProps> = ({
  refunds,
  permissions,
  onTransition,
  onEdit,
}) => {
  if (refunds.length === 0) {
    return (
      <div className="glass rounded-2xl p-12 text-center border border-border/30">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/30 mb-4">
          <Leaf className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
        </div>
        <h3 className="text-lg font-medium text-foreground mb-1">No refund requests found</h3>
        <p className="text-sm text-muted-foreground mb-4">All caught up! Your refund queue is clean.</p>
        <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1.5">
          <Recycle className="w-3.5 h-3.5" />
          <span>Paperless workflow — zero waste</span>
        </p>
      </div>
    );
  }

  const formatDate = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const formatAmount = (paise: number) => {
    if (paise <= 0) return '—';
    return `₹${(paise / 100).toLocaleString('en-IN')}`;
  };

  return (
    <div className="overflow-x-auto">
      <Table className="w-full shadow-sm rounded-md border-border/40">
        <TableHeader className="bg-muted/50">
          <TableRow className="border-b border-border/30">
            <TableCell className="text-left font-medium text-xs uppercase tracking-wider text-muted-foreground">Customer</TableCell>
            <TableCell className="text-left font-medium text-xs uppercase tracking-wider text-muted-foreground">Bank Details / Info</TableCell>
            <TableCell className="text-left font-medium text-xs uppercase tracking-wider text-muted-foreground">Files</TableCell>
            <TableCell className="text-right font-medium text-xs uppercase tracking-wider text-muted-foreground">Amount</TableCell>
            <TableCell className="text-center font-medium text-xs uppercase tracking-wider text-muted-foreground">Status</TableCell>
            <TableCell className="text-left font-medium text-xs uppercase tracking-wider text-muted-foreground">Created</TableCell>
            <TableCell className="text-right font-medium text-xs uppercase tracking-wider text-muted-foreground">Actions</TableCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {refunds.map((refund) => (
            <TableRow
              key={refund.id}
              className="hover:bg-emerald-50/30 dark:hover:bg-emerald-900/10 transition-colors border-b border-border/20 last:border-0"
            >
              <TableCell className="whitespace-normal">
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0" />
                  <span className="font-medium">{refund.customerName}</span>
                </div>
              </TableCell>
              <TableCell className="whitespace-normal max-w-[320px]">
                <p className="text-sm leading-relaxed break-words">{refund.bankDetails || '—'}</p>
                {refund.reason && (
                  <p className="text-xs text-muted-foreground mt-0.5 break-words">{refund.reason}</p>
                )}
              </TableCell>
              <TableCell className="whitespace-normal">
                {(() => {
                  const files = refund.files ?? refund.refundFiles ?? [];
                  return files.length > 0 ? (
                    <div className="space-y-2">
                      {files.map((file) => (
                        <div key={file.fileId} className="flex items-center justify-between gap-2">
                          <span
                            className="text-sm text-foreground flex-1 pr-1 whitespace-nowrap"
                            title={file.filename}
                          >
                            <Paperclip className="w-3.5 h-3.5 text-muted-foreground/50 mr-1.5 flex-shrink-0 inline" />
                            {file.filename.length > 10 ? `${file.filename.slice(0, 10)}…` : file.filename}
                          </span>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <a
                              href={`https://drive.google.com/file/d/${file.fileId}/preview`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 flex items-center gap-1 px-2 py-1 rounded bg-blue-50/50 dark:bg-blue-900/30 border border-blue-100/50 dark:border-blue-900/30 transition-colors"
                              title={`View ${file.filename}`}
                              aria-label={`View ${file.filename}`}
                            >
                              <ExternalLink className="w-3 h-3" /> View
                            </a>
                            <a
                              href={`https://drive.google.com/uc?export=download&id=${file.fileId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1 px-2 py-1 rounded bg-emerald-50/50 dark:bg-emerald-900/30 border border-emerald-100/50 dark:border-emerald-900/30 transition-colors"
                              title={`Download ${file.filename}`}
                              aria-label={`Download ${file.filename}`}
                            >
                              <Download className="w-3 h-3" /> Save
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                  );
                })()}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap font-medium tabular-nums">
                {formatAmount(refund.amountPaise)}
              </TableCell>
              <TableCell>
                <RefundStatusBadge status={refund.status} size="sm" />
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{formatDate(refund.createdAt)}</span>
                </div>
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <div className="flex items-center justify-end gap-2">
                  {getAllowedTransitionRules(refund.status, permissions).length > 0 && (
                    <button
                      onClick={() => onTransition?.(refund)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 rounded-lg transition-colors"
                      aria-label={`Transition refund: ${refund.customerName}`}
                    >
                      <Leaf className="w-3.5 h-3.5" />
                      Transition
                    </button>
                  )}
                  {permissions.canEdit && isEditableStatus(refund.status) && (
                    <button
                      onClick={() => onEdit?.(refund)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 rounded-lg transition-colors"
                      aria-label={`Edit refund: ${refund.customerName}`}
                    >
                      <User className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                  {permissions.canEdit && isEditableStatus(refund.status) && (
                    <button
                      onClick={() => onEdit?.(refund)}
                      className="inline-flex items-center justify-center p-2 text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-600 dark:hover:bg-emerald-100 dark:hover:bg-emerald-900/30 rounded-lg transition-colors"
                      aria-label={`View details: ${refund.customerName}`}
                      title="Edit details"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};