import { Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { OpportunityWorkspace } from '../model/types';
import { copyOpportunityText, openExternalOpportunityUrl } from '../services/clipboard';

export const SearchPanel = ({ workspace, onSave, onMessage }: { workspace: OpportunityWorkspace; onSave: (workspace: OpportunityWorkspace) => void; onMessage: (value: string) => void }) => {
  const updateQuery = (profileId: string, queryId: string, changes: Record<string, string | boolean>) => onSave({
    ...workspace,
    searchProfiles: workspace.searchProfiles.map((profile) => profile.id === profileId ? { ...profile, queries: profile.queries.map((query) => query.id === queryId ? { ...query, ...changes } : query) } : profile),
  });
  const duplicateQuery = (profileId: string, queryId: string) => onSave({
    ...workspace,
    searchProfiles: workspace.searchProfiles.map((profile) => {
      if (profile.id !== profileId) return profile;
      const source = profile.queries.find((query) => query.id === queryId);
      return source ? { ...profile, queries: [...profile.queries, { ...source, id: crypto.randomUUID(), label: `${source.label} (copia)`, lastReviewedAt: '' }] } : profile;
    }),
  });
  const copyAndMaybeOpen = async (query: string, url: string, shouldOpen: boolean) => {
    const copied = await copyOpportunityText(query);
    if (!copied) { onMessage('No se pudo copiar la consulta.'); return; }
    if (shouldOpen && !openExternalOpportunityUrl(url || 'https://www.linkedin.com/')) { onMessage('El navegador bloqueó la apertura. La consulta sí quedó copiada.'); return; }
    onMessage(shouldOpen ? 'Consulta copiada. Seleccioná Publicaciones y Más recientes en LinkedIn.' : 'Consulta copiada.');
  };
  return <section className="p-4 md:p-6" aria-labelledby="search-posts-title">
    <h2 id="search-posts-title" className="text-base font-bold text-slate-900">Buscar publicaciones</h2>
    <p className="mt-1 text-xs text-slate-500">El Radar solo copia consultas y abre el sitio configurado. No inspecciona resultados.</p>
    <div className="mt-4 space-y-6">{workspace.searchProfiles.map((profile) => <section key={profile.id} className="border-t border-slate-300 pt-3"><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-bold text-slate-800">{profile.label}</h3><span className="text-[10px] font-bold uppercase text-slate-500">{profile.roleFamily}</span></div><div className="space-y-3">{profile.queries.map((query) => {
      const days = query.lastReviewedAt ? Math.max(0, Math.floor((Date.now() - new Date(query.lastReviewedAt).getTime()) / 86_400_000)) : null;
      return <article key={query.id} className="border border-slate-200 bg-white p-3">
        <div className="grid gap-2 md:grid-cols-[minmax(10rem,0.5fr)_minmax(0,1.5fr)]"><label><span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Nombre</span><input value={query.label} onChange={(event) => updateQuery(profile.id, query.id, { label: event.target.value })} className="h-8 w-full border border-slate-300 px-2 text-xs" /></label><label><span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">URL de búsqueda</span><input value={query.searchUrl} onChange={(event) => updateQuery(profile.id, query.id, { searchUrl: event.target.value })} className="h-8 w-full border border-slate-300 px-2 text-xs" /></label></div>
        <textarea value={query.query} onChange={(event) => updateQuery(profile.id, query.id, { query: event.target.value })} rows={3} className="mt-2 w-full resize-y border border-slate-300 p-2 text-xs leading-5" />
        <div className="mt-2 flex flex-wrap items-center gap-2"><Button type="button" size="sm" onClick={() => copyAndMaybeOpen(query.query, query.searchUrl, true)}><ExternalLink size={14} aria-hidden="true" /> Copiar y abrir</Button><Button type="button" size="sm" variant="secondary" onClick={() => copyAndMaybeOpen(query.query, query.searchUrl, false)}><Copy size={14} aria-hidden="true" /> Copiar</Button><Button type="button" size="sm" variant="secondary" onClick={() => updateQuery(profile.id, query.id, { lastReviewedAt: new Date().toISOString() })}><RefreshCw size={14} aria-hidden="true" /> Marcar revisada</Button><Button type="button" size="sm" variant="secondary" onClick={() => duplicateQuery(profile.id, query.id)}>Duplicar</Button><label className="ml-auto flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={query.active} onChange={(event) => updateQuery(profile.id, query.id, { active: event.target.checked })} /> Activa</label><span className="text-[10px] text-slate-500">{days === null ? 'Nunca revisada' : `Revisada hace ${days} día${days === 1 ? '' : 's'}`}</span></div>
      </article>;
    })}</div></section>)}</div>
  </section>;
};
