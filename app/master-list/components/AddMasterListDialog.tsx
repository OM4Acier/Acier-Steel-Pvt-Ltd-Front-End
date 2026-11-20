'use client';

/**
 * app/master-list/components/AddMasterListDialog.tsx
 *
 * Modal form for appending one Master_List row. Visual language follows
 * app/orders/components/CreateOrderDialog.tsx: icon header, rounded cards,
 * scrollable body and a Close/Submit footer.
 */

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { apiClient } from '@/lib/api/client';
import { Check, Loader2, Plus, UserPlus } from 'lucide-react';
import {
  HIDDEN_APPEND_FIELDS,
  type AppendResponse,
  type SheetField,
  type SheetRow,
} from '../types';

const SHEET_KEY = 'Master_List';
/** Only these fields are dropdowns; every other field is free text. */
const SELECT_FIELDS = new Set(['type', 'level']);
/** Required regardless of the sheet metadata's `required` flag. */
const REQUIRED_FIELDS = new Set(['type', 'level']);

interface AddMasterListDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (row: SheetRow) => void;
  fields: SheetField[];
  typeOptions: string[];
  levelOptions: string[];
}

export const AddMasterListDialog: React.FC<AddMasterListDialogProps> = ({
  isOpen,
  onClose,
  onCreated,
  fields,
  typeOptions,
  levelOptions,
}) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sectionCardClass =
    'p-2 sm:p-4 rounded-[2rem] bg-gray-50/30 dark:bg-white/5 border border-gray-100 dark:border-white/10 space-y-1';
  const sectionLabelClass =
    'text-[10px] font-black uppercase text-blue-600 flex items-center gap-2 px-1';
  const inputHeight = 'h-12';

  const formFields = fields.filter((field) => !HIDDEN_APPEND_FIELDS.has(field.field));
  const hasValues = Object.values(values).some((value) => value.trim() !== '');
  const missingRequired = formFields.some(
    (field) =>
      (field.required || REQUIRED_FIELDS.has(field.field)) && !values[field.field]?.trim(),
  );

  const closeDialog = () => {
    setValues({});
    setError(null);
    setSubmitting(false);
    onClose();
  };

  const handleSubmit = async () => {
    const row = Object.fromEntries(
      Object.entries(values).filter(([, value]) => value.trim() !== ''),
    );
    if (!hasValues || missingRequired) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await apiClient.post<AppendResponse>(`/sheets-data/${SHEET_KEY}/rows`, { row });
      onCreated(res?.row ?? row);
      closeDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => { if (!open) closeDialog(); }}
    >
      <DialogContent className="sm:max-w-200 md:max-w-250 w-[96vw] p-0 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col h-[98vh] sm:h-auto max-h-[98vh] sm:max-h-[92vh] z-[9000] border-white/20 backdrop-blur-2xl bg-white dark:bg-gray-900">
        <DialogHeader className="px-8 py-5 border-b border-gray-100 dark:border-white/5 bg-white/40 dark:bg-gray-900/40 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <UserPlus className="w-6 h-6 text-white" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black tracking-tight">
                Add Master List Record
              </DialogTitle>
              <p className="text-[10px] uppercase font-bold text-gray-400 mt-0.5">
                Master List
              </p>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8 space-y-5 dialog-custom-scrollbar">
          <section className={sectionCardClass}>
            <h3 className={sectionLabelClass}>
              <Plus className="w-3.5 h-3.5" /> Record Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {formFields.map((field) => {
                const isSelect = SELECT_FIELDS.has(field.field);
                const isRequired = field.required || REQUIRED_FIELDS.has(field.field);
                const options = field.field === 'type' ? typeOptions : levelOptions;
                return (
                  <div key={field.field} className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase text-gray-400 ml-1">
                      {field.header || field.field}{isRequired ? ' *' : ''}
                    </Label>
                    {isSelect ? (
                      <SelectDropdown
                        options={options.map((value) => ({ value, label: value }))}
                        value={values[field.field] || undefined}
                        onValueChange={(value) =>
                          setValues((prev) => ({ ...prev, [field.field]: value }))
                        }
                        placeholder={`Select ${field.header || field.field}`}
                        triggerClassName={`${inputHeight} w-full py-2 data-[size=default]:h-12 rounded-2xl bg-white dark:bg-gray-900 border-gray-100 shadow-sm text-sm font-bold`}
                        contentClassName="z-[10001] rounded-2xl p-2 shadow-2xl border-gray-100 max-h-60 overflow-y-auto"
                      />
                    ) : (
                      <Input
                        className={`${inputHeight} py-2 rounded-2xl bg-white dark:bg-gray-900 border-gray-100 shadow-sm text-sm font-bold`}
                        value={values[field.field] ?? ''}
                        onChange={(event) =>
                          setValues((prev) => ({
                            ...prev,
                            [field.field]: event.target.value,
                          }))
                        }
                        placeholder={`Enter ${field.header || field.field}`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {missingRequired && (
              <p className="px-1 pt-1 text-[10px] font-bold uppercase text-amber-600">
                Type and Level are required.
              </p>
            )}
            {error && (
              <p className="px-3 pt-2 text-xs text-destructive">{error}</p>
            )}
          </section>
        </div>

        <DialogFooter className="px-8 py-6 border-t border-gray-100 dark:border-white/5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl">
          <div className="flex w-full items-center justify-end gap-5">
            <Button
              variant="ghost"
              onClick={closeDialog}
              className="h-12 px-8 rounded-2xl font-black text-xs text-gray-400 hover:bg-gray-50 transition-all"
            >
              Close
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting || !hasValues || missingRequired}
              className="h-12 px-10 rounded-2xl font-black text-xs bg-blue-600 hover:bg-blue-700 text-white shadow-2xl shadow-blue-600/20 transition-all active:scale-95"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin mr-3" />
              ) : (
                <Check className="w-4 h-4 mr-3" />
              )}
              Submit
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AddMasterListDialog;
