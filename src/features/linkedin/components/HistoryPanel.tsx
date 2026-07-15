import { Clock3 } from 'lucide-react';
import type { LinkedInChangeHistory } from '../model/types';

export const HistoryPanel = ({ history }: { history: LinkedInChangeHistory[] }) => (
  <section aria-labelledby="history-title">
    <div className="mb-4"><h2 id="history-title" className="text-base font-bold text-slate-900">Historial de modificaciones</h2><p className="mt-1 text-xs text-slate-500">Se conservan las entradas más recientes según el límite configurable.</p></div>
    {history.length === 0 ? <p className="text-sm text-slate-500">No hay cambios confirmados en el historial.</p> : (
      <ol className="space-y-3">
        {[...history].reverse().map((item) => (
          <li key={item.id} className="rounded-md border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase text-slate-500"><Clock3 size={14} /><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('es-AR')}</time><span>{item.section}</span><span>{item.status}</span></div>
            <p className="mt-2 text-sm font-semibold text-slate-900">{item.reason}</p>
            <p className="mt-1 text-xs text-slate-500">Fuente: {item.source}</p>
            {(item.previousText || item.nextText) && <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2"><pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded bg-red-50 p-2 font-sans">{item.previousText || 'Sin contenido anterior'}</pre><pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded bg-emerald-50 p-2 font-sans">{item.nextText || 'Sin contenido nuevo'}</pre></div>}
          </li>
        ))}
      </ol>
    )}
  </section>
);
