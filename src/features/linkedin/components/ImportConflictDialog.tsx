import { useEffect, useRef } from 'react';
import { Files, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';

interface ImportConflictDialogProps {
  conflicts: string[];
  onReplace: () => void;
  onCopy: () => void;
  onSkip: () => void;
  onCancel: () => void;
}

export const ImportConflictDialog = ({
  conflicts,
  onReplace,
  onCopy,
  onSkip,
  onCancel,
}: ImportConflictDialogProps) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      previousFocus.current?.focus({ preventScroll: true });
    };
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4" role="presentation">
      <div className="w-full max-w-lg rounded-md border border-slate-200 bg-white p-5 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="linkedin-import-conflict-title">
        <div className="flex items-start gap-3">
          <Files className="mt-0.5 text-amber-700" size={20} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="linkedin-import-conflict-title" className="text-base font-bold text-slate-900">Resolver conflictos de importación</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{conflicts.length} workspace(s) ya existen. Ningún dato se modificará hasta que elijas una opción.</p>
            <ul className="mt-2 max-h-32 overflow-y-auto rounded bg-slate-50 p-2 text-xs text-slate-700">
              {conflicts.map((label) => <li key={label}>{label}</li>)}
            </ul>
          </div>
          <button type="button" onClick={onCancel} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Cancelar importación"><X size={18} /></button>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button ref={cancelRef} type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
          <Button type="button" variant="secondary" onClick={onSkip}>Omitir existentes</Button>
          <Button type="button" variant="secondary" onClick={onCopy}>Importar como copia</Button>
          <Button type="button" variant="danger" onClick={onReplace}>Reemplazar existentes</Button>
        </div>
      </div>
    </div>
  );
};
