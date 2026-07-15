import { FileInput, Plus, Search } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { OpportunityWorkspace } from '../model/types';

interface DashboardPanelProps {
  workspace: OpportunityWorkspace;
  onOpen: (id: string) => void;
  onAdd: () => void;
  onImport: () => void;
  onSearch: () => void;
}

export const DashboardPanel = ({ workspace, onOpen, onAdd, onImport, onSearch }: DashboardPanelProps) => {
  const values = workspace.opportunities;
  const metrics = [
    ['Nuevas esta semana', values.filter((item) => item.dateInfo.recency === 'recent' && item.status === 'new').length],
    ['Recientes', values.filter((item) => item.dateInfo.recency === 'recent').length],
    ['Prioridad alta', values.filter((item) => item.priority === 'high').length],
    ['En preparación', values.filter((item) => item.status === 'preparing').length],
    ['Listas para enviar', values.filter((item) => item.status === 'ready').length],
    ['Postuladas', values.filter((item) => item.status === 'applied').length],
    ['Respuestas', values.filter((item) => item.status === 'response').length],
    ['Entrevistas', values.filter((item) => item.status === 'interview').length],
    ['Sin fecha', values.filter((item) => item.dateInfo.recency === 'unknown').length],
  ] as const;
  return <section className="p-4 md:p-6" aria-labelledby="opportunity-dashboard-title">
    <h2 id="opportunity-dashboard-title" className="text-base font-bold text-slate-900">Resumen operativo</h2>
    <div className="mt-4 grid grid-cols-2 gap-px border border-slate-200 bg-slate-200 sm:grid-cols-3 xl:grid-cols-5">{metrics.map(([label, value]) => <div key={label} className="bg-white p-3"><p className="text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-600">{label}</p></div>)}</div>
    <div className="mt-6"><h3 className="text-xs font-bold uppercase text-slate-500">Actividad reciente</h3><div className="mt-2 divide-y divide-slate-200 border-y border-slate-200">{values.slice(0, 8).map((item) => <button key={item.id} type="button" onClick={() => onOpen(item.id)} className="flex w-full items-center justify-between gap-3 bg-white px-2 py-3 text-left hover:bg-slate-50"><span><strong className="block text-sm text-slate-900">{item.title || 'Cargo pendiente'}</strong><span className="text-xs text-slate-500">{item.company || 'Empresa pendiente'}</span></span><span className="text-[10px] font-bold uppercase text-slate-500">{item.status}</span></button>)}</div>{values.length === 0 && <div className="mt-3 border-l-2 border-teal-600 bg-white p-4"><p className="text-sm font-semibold text-slate-800">Este workspace está listo para comenzar.</p><p className="mt-1 text-xs leading-5 text-slate-600">Pegá una publicación para analizarla, restaurá un backup o abrí las búsquedas preparadas. No necesitás exportar JSON ni crear un backup antes.</p><div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" onClick={onAdd}><Plus size={14} aria-hidden="true" /> Agregar publicación</Button><Button type="button" size="sm" variant="secondary" onClick={onImport}><FileInput size={14} aria-hidden="true" /> Importar</Button><Button type="button" size="sm" variant="secondary" onClick={onSearch}><Search size={14} aria-hidden="true" /> Configurar búsquedas</Button></div></div>}</div>
  </section>;
};
