import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  SkipForward,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { LinkedInStepStatus, LinkedInUpdateStep, LinkedInWorkspace } from '../model/types';
import { nextPendingStep, workspaceProgress } from '../model/workspace';
import { profileTextForSection } from '../utils/cvAdapter';
import { diffWords } from '../utils/diff';

interface GuidedUpdaterProps {
  workspace: LinkedInWorkspace;
  onCopy: (step: LinkedInUpdateStep, text: string, open: boolean) => Promise<boolean>;
  onStatus: (stepId: string, status: LinkedInStepStatus) => void;
  onNotes: (stepId: string, notes: string) => void;
  onOpenProfile: () => void;
  compact?: boolean;
  initialStepId?: string;
  initialFilter?: 'all' | LinkedInStepStatus;
  onNavigationChange?: (stepId: string, filter: 'all' | LinkedInStepStatus) => void;
}

const statusLabels: Record<LinkedInStepStatus, string> = {
  pending: 'Pendiente',
  ready: 'Listo',
  copied: 'Copiado',
  applied: 'Aplicado',
  skipped: 'Omitido',
};

export const GuidedUpdater = ({
  workspace,
  onCopy,
  onStatus,
  onNotes,
  onOpenProfile,
  compact = false,
  initialStepId = '',
  initialFilter = 'all',
  onNavigationChange,
}: GuidedUpdaterProps) => {
  const [selectedId, setSelectedId] = useState(() => workspace.steps.some((step) => step.id === initialStepId)
    ? initialStepId
    : nextPendingStep(workspace)?.id ?? workspace.steps[0]?.id ?? '');
  const [filter, setFilter] = useState<'all' | LinkedInStepStatus>(initialFilter);
  const progress = workspaceProgress(workspace);
  const filtered = useMemo(
    () => filter === 'all' ? workspace.steps : workspace.steps.filter((step) => step.status === filter),
    [filter, workspace.steps],
  );
  const selected = workspace.steps.find((step) => step.id === selectedId) ?? filtered[0] ?? workspace.steps[0];
  const selectedIndex = workspace.steps.findIndex((step) => step.id === selected?.id);
  const draftText = selected ? profileTextForSection(workspace.draft, selected.section, selected.entityId) : '';
  const currentText = selected ? profileTextForSection(workspace.current, selected.section, selected.entityId) : '';

  useEffect(() => {
    onNavigationChange?.(selected?.id ?? '', filter);
  }, [filter, onNavigationChange, selected?.id]);

  const goNext = () => {
    const next = workspace.steps[selectedIndex + 1] ?? workspace.steps[0];
    if (next) setSelectedId(next.id);
  };
  const goPrevious = () => {
    const previous = workspace.steps[selectedIndex - 1] ?? workspace.steps[workspace.steps.length - 1];
    if (previous) setSelectedId(previous.id);
  };
  const goPending = () => {
    const next = nextPendingStep(workspace, selected?.id);
    if (next) setSelectedId(next.id);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches('input, textarea, select, [contenteditable="true"]') || !event.altKey || !selected) return;
      if (event.key.toLocaleLowerCase() === 'c') {
        event.preventDefault();
        void onCopy(selected, draftText, false);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrevious();
      } else if (event.key.toLocaleLowerCase() === 'a') {
        event.preventDefault();
        onStatus(selected.id, 'applied');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!selected) return <p className="text-sm text-slate-600">No hay pasos. Regenerá el checklist desde el borrador.</p>;

  return (
    <div className={compact ? 'min-h-0' : 'grid min-h-0 gap-5 xl:grid-cols-[280px_minmax(0,1fr)]'}>
      {!compact && <aside className="min-w-0 border-b border-slate-200 pb-4 xl:border-b-0 xl:border-r xl:pb-0 xl:pr-4">
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700"><span>Progreso</span><span>{progress.completed}/{progress.total}</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percentage} aria-label="Progreso de actualización">
            <div className="h-full bg-emerald-700" style={{ width: `${progress.percentage}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-500">{progress.pending} pendiente(s)</p>
        </div>
        <label className="block text-xs font-semibold text-slate-600">Filtrar pasos
          <select value={filter} onChange={(event) => setFilter(event.target.value as 'all' | LinkedInStepStatus)} className="mt-1 h-9 w-full rounded border border-slate-300 bg-white px-2">
            <option value="all">Todos</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="mt-3 max-h-72 space-y-1 overflow-y-auto xl:max-h-[58vh]">
          {filtered.map((step) => (
            <button key={step.id} type="button" onClick={() => setSelectedId(step.id)} className={`w-full rounded px-3 py-2 text-left ${selected.id === step.id ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}>
              <span className="block truncate text-xs font-semibold">{step.label}</span>
              <span className={`mt-0.5 block text-[10px] ${selected.id === step.id ? 'text-slate-300' : 'text-slate-500'}`}>{statusLabels[step.status]}</span>
            </button>
          ))}
        </div>
        <Button type="button" className="mt-3 w-full" size="sm" variant="secondary" onClick={goPending}><SkipForward size={14} className="mr-1.5" /> Próximo pendiente</Button>
      </aside>}

      <section className="min-w-0" aria-labelledby="guided-step-title">
        {compact && <div className="mb-4 flex items-center gap-3 text-xs text-slate-600"><span className="font-semibold">Progreso {progress.completed}/{progress.total}</span><div className="h-2 min-w-24 flex-1 overflow-hidden rounded bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percentage}><div className="h-full bg-emerald-700" style={{ width: `${progress.percentage}%` }} /></div><span>{progress.pending} pendiente(s)</span></div>}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><span className="text-[11px] font-bold uppercase text-slate-500">{selected.section} · {statusLabels[selected.status]}</span><h2 id="guided-step-title" className="mt-1 text-lg font-bold text-slate-900">{selected.label}</h2></div>
          <Button type="button" size="sm" variant="secondary" onClick={onOpenProfile}><ExternalLink size={14} className="mr-1.5" /> Abrir mi perfil</Button>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div><h3 className="mb-1 text-xs font-bold uppercase text-slate-500">Estado actual declarado</h3><pre className="min-h-32 whitespace-pre-wrap rounded border border-slate-200 bg-slate-50 p-3 font-sans text-sm leading-6 text-slate-700">{currentText || 'Sin contenido registrado'}</pre></div>
          <div><h3 className="mb-1 text-xs font-bold uppercase text-slate-500">Propuesta editable</h3><pre className="min-h-32 whitespace-pre-wrap rounded border border-slate-200 bg-white p-3 font-sans text-sm leading-6 text-slate-900">{draftText || 'Sin contenido preparado'}</pre></div>
        </div>
        {currentText && draftText && currentText !== draftText && (
          <p className="mt-3 rounded bg-slate-50 p-3 text-xs leading-5 text-slate-700" aria-label="Diferencia del paso">
            {diffWords(currentText, draftText).map((token, index) => <span key={`${token.type}-${index}`} className={token.type === 'added' ? 'bg-emerald-200' : token.type === 'removed' ? 'bg-red-200 line-through' : ''}>{token.value}</span>)}
          </p>
        )}

        <label className="mt-4 block text-xs font-semibold text-slate-600">Nota del paso
          <textarea value={selected.notes} onChange={(event) => onNotes(selected.id, event.target.value)} rows={3} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-sm" />
        </label>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" disabled={!draftText.trim()} onClick={() => void onCopy(selected, draftText, false)}><Copy size={14} className="mr-1.5" /> Copiar</Button>
          <Button type="button" size="sm" variant="secondary" disabled={!draftText.trim()} onClick={() => void onCopy(selected, draftText, true)}><ExternalLink size={14} className="mr-1.5" /> Copiar y abrir</Button>
          <Button type="button" size="sm" variant="secondary" disabled={!draftText.trim()} onClick={async () => { if (await onCopy(selected, draftText, false)) goNext(); }}><ClipboardCheck size={14} className="mr-1.5" /> Copiar y siguiente</Button>
          <Button type="button" size="sm" onClick={() => { onStatus(selected.id, 'applied'); goPending(); }}><Check size={14} className="mr-1.5" /> Marcar aplicado y continuar</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => { onStatus(selected.id, 'skipped'); goPending(); }}>Omitir</Button>
        </div>
        <div className="mt-5 flex justify-between border-t border-slate-200 pt-3">
          <Button type="button" size="sm" variant="ghost" onClick={goPrevious}><ArrowLeft size={14} className="mr-1.5" /> Anterior</Button>
          <Button type="button" size="sm" variant="ghost" onClick={goNext}>Siguiente <ArrowRight size={14} className="ml-1.5" /></Button>
        </div>
      </section>
    </div>
  );
};
