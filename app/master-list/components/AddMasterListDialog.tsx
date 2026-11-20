'use client';

/**
 * app/master-list/components/AddMasterListDialog.tsx
 *
 * Glass control-center modal for appending one Master_List row.
 * Fields stay metadata-driven; grouping is only a layout aid and unknown
 * fields fall into an "Additional details" section.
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
import {
  AlertCircle,
  Check,
  FileText,
  Layers,
  Loader2,
  MapPin,
  Plus,
  UserRound,
} from 'lucide-react';
import {
  HIDDEN_APPEND_FIELDS,
  type AppendResponse,
  type SheetField,
  type SheetRow,
} from '../types';

const SHEET_KEY = 'Master_List';
const SELECT_FIELDS = new Set(['type', 'level']);
const REQUIRED_FIELDS = new Set(['type', 'level']);

const FIELD_GROUPS = [
  { title: 'Identity', icon: UserRound, fields: ['company', 'contactName', 'phone1', 'phone2', 'email'] },
  { title: 'Address & tax', icon: MapPin, fields: ['address', 'city', 'gstNo', 'website'] },
  { title: 'Classification', icon: Layers, fields: ['type', 'level', 'topClient', 'otherTags', 'inInterakt', 'source'] },
  { title: 'Notes', icon: FileText, fields: ['notes'] },
] as const;

const GROUPED_FIELDS = new Set<string>(FIELD_GROUPS.flatMap((group) => group.fields));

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

  const formFields = fields.filter((field) => !HIDDEN_APPEND_FIELDS.has(field.field));
  const hasValues = Object.values(values).some((value) => value.trim() !== '');
  const missingRequired = formFields.some(
    (field) =>
      (field.required || REQUIRED_FIELDS.has(field.field)) && !values[field.field]?.trim(),
  );

  const groups = FIELD_GROUPS
    .map((group) => ({
      ...group,
      fields: formFields.filter((field) => (group.fields as readonly string[]).includes(field.field)),
    }))
    .filter((group) => group.fields.length > 0);
  const extraFields = formFields.filter((field) => !GROUPED_FIELDS.has(field.field));

  const controlClass =
    'h-12 py-2 rounded-xl border border-gray-200/70 dark:border-white/10 bg-white/80 dark:bg-gray-900/60 shadow-sm text-sm font-bold placeholder:font-medium focus-visible:border-blue-500 focus-visible:ring-4 focus-visible:ring-blue-500/10';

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

  const renderField = (field: SheetField) => {
    const isSelect = SELECT_FIELDS.has(field.field);
    const isRequired = field.required || REQUIRED_FIELDS.has(field.field);
    const invalid = isRequired && !values[field.field]?.trim();
    const options = field.field === 'type' ? typeOptions : levelOptions;
    const label = field.header || field.field;

    return (
      <div key={field.field} className="space-y-1.5">
        <Label className="text-[10px] font-black uppercase tracking-wider text-gray-400 ml-1">
          {label}{isRequired ? ' *' : ''}
        </Label>
        {isSelect ? (
          <SelectDropdown
            options={options.map((value) => ({ value, label: value }))}
            value={values[field.field] || undefined}
            onValueChange={(value) =>
              setValues((prev) => ({ ...prev, [field.field]: value }))
            }
            placeholder={`Select ${label}`}
            triggerClassName={`${controlClass} w-full data-[size=default]:h-12`}
            contentClassName="z-[10001] rounded-xl p-2 shadow-2xl border-gray-100 max-h-60 overflow-y-auto"
          />
        ) : (
          <Input
            className={controlClass}
            value={values[field.field] ?? ''}
            onChange={(event) =>
              setValues((prev) => ({ ...prev, [field.field]: event.target.value }))
            }
            placeholder={`Enter ${label}`}
          />
        )}
        {invalid && (
          <p className="flex items-center gap-1 px-1 text-[10px] font-bold text-destructive">
            <AlertCircle className="h-3 w-3" /> {label} is required
          </p>
        )}
      </div>
    );
  };

  const renderSection = (
    title: string,
    Icon: React.ComponentType<{ className?: string }>,
    sectionFields: SheetField[],
  ) => (
    <section
      key={title}
      className="rounded-2xl border border-white/60 dark:border-white/10 bg-white/60 dark:bg-white/5 p-4 sm:p-5 shadow-sm backdrop-blur-xl"
    >
      <div className="mb-4 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-300">
          {title}
        </h3>
        <span className="ml-auto rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-black text-blue-600 dark:text-blue-400">
          {sectionFields.length}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sectionFields.map(renderField)}
      </div>
    </section>
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) closeDialog(); }}>
      <DialogContent className="sm:max-w-3xl w-[96vw] p-0 rounded-[2rem] border border-white/30 bg-white/85 dark:bg-gray-900/85 shadow-2xl shadow-blue-600/20 backdrop-blur-2xl overflow-hidden flex flex-col h-[98vh] sm:h-auto max-h-[98vh] sm:max-h-[92vh] z-[9000]">
        <DialogHeader className="px-6 sm:px-8 py-6 border-b border-white/50 dark:border-white/10 bg-gradient-to-r from-blue-600/10 via-indigo-500/5 to-transparent">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-lg shadow-indigo-500/25">
              <UserRound className="h-6 w-6 text-white" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-xl font-black tracking-tight text-transparent">
                Add Master List Record
              </DialogTitle>
              <div className="mt-1 flex items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  Master List
                </p>
                <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">
                  New record
                </span>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 sm:px-8 py-6 dialog-custom-scrollbar">
          {groups.map((group) => renderSection(group.title, group.icon, group.fields))}
          {extraFields.length > 0 && renderSection('Additional details', Plus, extraFields)}
          {error && (
            <p className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs font-bold text-destructive">
              <AlertCircle className="h-4 w-4" /> {error}
            </p>
          )}
        </div>

        <DialogFooter className="px-6 sm:px-8 py-5 border-t border-white/50 dark:border-white/10 bg-white/70 dark:bg-gray-900/70 backdrop-blur-xl">
          <div className="flex w-full items-center justify-end gap-3">
            <Button
              variant="ghost"
              onClick={closeDialog}
              className="h-12 rounded-xl px-7 font-black text-xs text-gray-400 hover:bg-gray-50 dark:hover:bg-white/5 transition-all"
            >
              Close
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting || !hasValues || missingRequired}
              className="h-12 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-9 font-black text-xs text-white shadow-lg shadow-indigo-500/25 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-95 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="mr-3 h-4 w-4 animate-spin" />
              ) : (
                <Check className="mr-3 h-4 w-4" />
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
