import { useMemo, useState } from 'react';
import { ArrowRight, Filter } from 'lucide-react';
import type { LinkedInProfileChange } from '../model/types';
import { diffWords } from '../utils/diff';

interface DiffPanelProps {
  changes: LinkedInProfileChange[];
}

export const DiffPanel = ({ changes }: DiffPanelProps) => {
  const [section, setSection] = useState('all');
  const filtered = useMemo(
    () => section === 'all' ? changes : changes.filter((change) => change.section === section),
    [changes, section],
  );
  const sections = Array.from(new Set(changes.map((change) => change.section)));

  return (
    <section aria-labelledby="linkedin-diff-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="linkedin-diff-title" className="text-base font-bold text-slate-900">Diferencias actual / borrador</h2>
          <p className="mt-1 text-xs text-slate-500">{changes.length} cambio(s) estructurado(s), sin leer LinkedIn.</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Filter size={15} aria-hidden="true" />
          <span className="sr-only">Filtrar diferencias</span>
          <select value={section} onChange={(event) => setSection(event.target.value)} className="h-8 rounded border border-slate-300 bg-white px-2">
            <option value="all">Todas</option>
            {sections.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="border-l-2 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">No hay diferencias en este filtro.</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((change) => (
            <article key={change.id} className="rounded-md border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold uppercase text-slate-700">{change.type}</span>
                <span className="text-slate-400">{change.section}</span>
                {change.intentional && <span className="border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-blue-800">Intencional</span>}
              </div>
              <h3 className="mt-1 text-sm font-semibold text-slate-900">{change.label}</h3>
              {(change.previousValue || change.nextValue) && (
                <div className="mt-2 grid gap-2 text-xs lg:grid-cols-[1fr_auto_1fr] lg:items-start">
                  <pre className="whitespace-pre-wrap rounded bg-red-50 p-2 font-sans leading-5 text-red-950">{change.previousValue || 'Sin contenido'}</pre>
                  <ArrowRight className="hidden text-slate-400 lg:block" size={16} aria-hidden="true" />
                  <pre className="whitespace-pre-wrap rounded bg-emerald-50 p-2 font-sans leading-5 text-emerald-950">{change.nextValue || 'Sin contenido'}</pre>
                </div>
              )}
              {change.previousValue && change.nextValue && change.previousValue.length + change.nextValue.length < 2_000 && (
                <p className="mt-2 rounded bg-slate-50 p-2 text-xs leading-5 text-slate-700" aria-label="Diferencia por palabras">
                  {diffWords(change.previousValue, change.nextValue).map((token, index) => (
                    <span
                      key={`${token.type}-${index}`}
                      className={token.type === 'added' ? 'bg-emerald-200' : token.type === 'removed' ? 'bg-red-200 line-through' : ''}
                    >{token.value}</span>
                  ))}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
