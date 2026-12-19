import React, { useState, useEffect, useRef } from 'react';
import { Pencil, Check, X, Loader2 } from 'lucide-react';

interface OrderInlineNotesProps {
  notes: string;
  canEdit: boolean;
  isSaving: boolean;
  onSave: (nextNotes: string) => void;
}

export const OrderInlineNotes: React.FC<OrderInlineNotesProps> = ({
  notes,
  canEdit,
  isSaving,
  onSave,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(notes);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(notes);
    }
  }, [notes, isEditing]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [isEditing]);

  const isDirty = draft !== notes;

  const handleSave = () => {
    const trimmed = draft.trim();
    if (!isDirty) {
      setIsEditing(false);
      return;
    }
    onSave(trimmed);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setDraft(notes);
    setIsEditing(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Internal Staff Notes
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="text-slate-500 dark:text-slate-400">Private to admin team</span>
          {isEditing && isDirty && (
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              · Unsaved changes
            </span>
          )}
        </div>

        {canEdit && !isEditing && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:underline cursor-pointer min-h-[32px] px-1"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{notes.trim() ? 'Edit note' : 'Add note'}</span>
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-2.5">
          <textarea
            ref={textareaRef}
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSave();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                handleCancel();
              }
            }}
            placeholder="Record VIP requests, supplier follow-ups, or refund context..."
            className="w-full text-xs sm:text-[13px] p-3 rounded-lg border border-[#0b66f5] bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0b66f5]/15 resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              Press Ctrl/Cmd + Enter to save · Esc to cancel
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSaving}
                className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || !isDirty}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#0b66f5] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>{isSaving ? 'Saving...' : 'Save note'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onClick={() => canEdit && setIsEditing(true)}
          role={canEdit ? 'button' : undefined}
          tabIndex={canEdit ? 0 : undefined}
          onKeyDown={(e) => {
            if (canEdit && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              setIsEditing(true);
            }
          }}
          className={`rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap transition-colors ${
            canEdit ? 'cursor-pointer hover:border-[#0b66f5]/50' : ''
          }`}
        >
          {notes.trim() ? (
            <span className="text-slate-700 dark:text-slate-200">{notes}</span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">
              {canEdit
                ? 'No internal notes yet. Click here to add private staff notes for this order.'
                : 'No internal notes recorded for this order.'}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
