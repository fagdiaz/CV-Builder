import { useRef, useState, type ChangeEvent } from 'react';
import { BriefcaseBusiness, DatabaseBackup, FileInput, Inbox, LayoutDashboard, Plus, Search, Send, Users } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import type { AccentTheme, CVData } from '../../types/resume';
import type { CVPreset } from '../../utils/cvData';
import { CapturePanel } from './components/CapturePanel';
import { DashboardPanel } from './components/DashboardPanel';
import { InboxPanel } from './components/InboxPanel';
import { PreparationPanel } from './components/PreparationPanel';
import { SearchPanel } from './components/SearchPanel';
import { useOpportunityWorkspaces } from './hooks/useOpportunityWorkspaces';
import { detectOpportunityJsonKind, parseOpportunityWorkspaceList, sanitizeOpportunityWorkspace } from './model/schema';
import type { Opportunity, OpportunityPreferences, OpportunityWorkspace } from './model/types';
import { buildOpportunityBackup } from './utils/exports';
import { downloadOpportunityFile } from './services/storage';
import { openExternalOpportunityUrl } from './services/clipboard';
import { mergeOpportunities } from './utils/duplicates';

interface OpportunityWorkspaceProps {
  currentCV: CVData;
  presets: CVPreset[];
  selectedPresetId: string;
  activeTheme: AccentTheme;
  onSavePreset: (preset: CVPreset) => void;
  onGoToCV: () => void;
  onLoadCvPreset: (value: unknown, filename: string) => void;
}

type ImportChoice = 'replace' | 'copy' | 'merge' | 'skip';

const SourcesPanel = ({ workspace, onSave }: { workspace: OpportunityWorkspace; onSave: (workspace: OpportunityWorkspace) => void }) => {
  const add = () => onSave({ ...workspace, followedSources: [...workspace.followedSources, { id: crypto.randomUUID(), type: 'recruiter', name: '', organization: '', url: '', specialty: '', lastReviewedAt: '', notes: '', active: true }] });
  return <section className="p-4 md:p-6"><div className="flex items-center justify-between"><div><h2 className="text-base font-bold text-slate-900">Fuentes seguidas</h2><p className="text-xs text-slate-500">Registro local simple de recruiters y empresas.</p></div><Button type="button" size="sm" onClick={add}><Plus size={14} aria-hidden="true" /> Agregar fuente</Button></div><div className="mt-4 divide-y divide-slate-200 border-y border-slate-200">{workspace.followedSources.map((source) => <div key={source.id} className="grid gap-2 py-3 md:grid-cols-[8rem_1fr_1fr_1.5fr_auto]"><select value={source.type} onChange={(event) => onSave({ ...workspace, followedSources: workspace.followedSources.map((item) => item.id === source.id ? { ...item, type: event.target.value as 'recruiter' | 'company' } : item) })} className="h-8 border border-slate-300 px-2 text-xs"><option value="recruiter">Recruiter</option><option value="company">Empresa</option></select>{(['name', 'organization', 'url'] as const).map((field) => <input key={field} value={source[field]} onChange={(event) => onSave({ ...workspace, followedSources: workspace.followedSources.map((item) => item.id === source.id ? { ...item, [field]: event.target.value } : item) })} placeholder={field === 'name' ? 'Nombre' : field === 'organization' ? 'Organización' : 'https://...'} className="h-8 border border-slate-300 px-2 text-xs" />)}<div className="flex gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => source.url && openExternalOpportunityUrl(source.url)}>Abrir</Button><Button type="button" size="sm" variant="secondary" onClick={() => onSave({ ...workspace, followedSources: workspace.followedSources.filter((item) => item.id !== source.id) })}>Quitar</Button></div></div>)}</div>{workspace.followedSources.length === 0 && <p className="mt-3 text-sm text-slate-500">No hay fuentes registradas.</p>}</section>;
};

export default function OpportunityWorkspaceView({ currentCV, presets, selectedPresetId, activeTheme, onSavePreset, onGoToCV, onLoadCvPreset }: OpportunityWorkspaceProps) {
  const store = useOpportunityWorkspaces();
  const workspace = store.activeWorkspace;
  const [showCapture, setShowCapture] = useState(false);
  const [message, setMessage] = useState('');
  const [pendingImport, setPendingImport] = useState<OpportunityWorkspace[] | null>(null);
  const [foreignImport, setForeignImport] = useState<{ value: unknown; filename: string } | null>(null);
  const [comparisonPresetId, setComparisonPresetId] = useState(selectedPresetId || 'current');
  const importRef = useRef<HTMLInputElement>(null);
  const view = store.preferences.lastView;
  const selectedId = store.preferences.lastOpportunityId || workspace?.opportunities[0]?.id || '';
  const comparisonPreset = presets.find((preset) => preset.id === comparisonPresetId);
  const comparisonCV = comparisonPreset?.data ?? currentCV;
  const hasComparisonCV = Boolean(comparisonCV.personalInfo.name.trim())
    && comparisonCV.personalInfo.name.trim().toLocaleLowerCase('es') !== 'nombre apellido';

  if (!workspace) return <div className="p-6 text-sm text-slate-500">No se pudo inicializar el Radar.</div>;
  const save = (next: OpportunityWorkspace) => store.upsertWorkspace(next, false);
  const setView = (next: OpportunityPreferences['lastView']) => store.setPreferences({ lastView: next });
  const selectOpportunity = (opportunityId: string) => store.setPreferences({ lastOpportunityId: opportunityId });
  const prepareOpportunity = (opportunityId: string) => { selectOpportunity(opportunityId); setView('prepare'); };

  const backup = (compact = false) => {
    const updated = { ...workspace, lastBackupAt: new Date().toISOString() };
    const downloaded = downloadOpportunityFile(
      compact ? 'opportunities-backup-compact.json' : 'opportunities-backup.json',
      buildOpportunityBackup(store.workspaces.map((item) => item.id === updated.id ? updated : item), compact),
      'application/json',
    );
    if (downloaded) {
      save(updated);
      setMessage(compact ? 'Backup compacto descargado.' : 'Backup completo descargado.');
    } else setMessage('El navegador bloqueó la descarga del backup. Los datos permanecen en memoria.');
  };

  const readBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    try {
      const all: OpportunityWorkspace[] = [];
      for (const file of files) {
        const content = await file.text();
        const kind = detectOpportunityJsonKind(content);
        if (kind === 'cv-preset') {
          setForeignImport({ value: JSON.parse(content) as unknown, filename: file.name });
          setMessage('Este archivo es un preset de CV. Podés cargarlo en el Editor para usarlo al comparar oportunidades.');
          return;
        }
        if (kind === 'linkedin-workspace') {
          setMessage('Este archivo pertenece al Asistente LinkedIn. No se importó ningún workspace de Oportunidades.');
          return;
        }
        if (kind === 'invalid-json') throw new Error('El archivo contiene JSON inválido. No se importó ningún dato.');
        if (kind === 'unknown') throw new Error('El archivo JSON no es un workspace ni un backup de Oportunidades compatible.');
        all.push(...parseOpportunityWorkspaceList(content));
      }
      const duplicateIds = all.some((incoming) => store.workspaces.some((current) => current.id === incoming.id));
      if (duplicateIds) setPendingImport(all); else { store.importWorkspaces(all); setMessage(`${all.length} workspace(s) importado(s).`); }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'El backup no es válido.'); }
  };

  const applyAndSelectNext = (applied: Opportunity) => {
    const nextWorkspace = {
      ...workspace,
      opportunities: workspace.opportunities.map((item) => item.id === applied.id ? applied : item),
    };
    save(nextWorkspace);
    const terminal = new Set(['applied', 'discarded', 'rejected', 'offer', 'archived']);
    const next = nextWorkspace.opportunities.find((item) => item.id !== applied.id && !terminal.has(item.status));
    if (next) {
      selectOpportunity(next.id); setView('prepare');
      setMessage(`Postulación marcada como aplicada. Continuás con ${next.title || 'la siguiente oportunidad pendiente'}.`);
    } else {
      setView('inbox');
      setMessage('Postulación marcada como aplicada. No quedan oportunidades pendientes.');
    }
  };

  const resolveImport = (choice: ImportChoice) => {
    if (!pendingImport) return;
    const existing = new Map(store.browserWorkspaces.map((item) => [item.id, item]));
    if (choice === 'replace') for (const incoming of pendingImport) existing.set(incoming.id, incoming);
    if (choice === 'copy') for (const incoming of pendingImport) {
      const copyId = crypto.randomUUID();
      existing.set(copyId, { ...incoming, id: copyId, label: `${incoming.label} (copia importada)`, updatedAt: new Date().toISOString() });
    }
    if (choice === 'merge') for (const incoming of pendingImport) {
      const current = existing.get(incoming.id);
      if (!current) { existing.set(incoming.id, incoming); continue; }
      const merged = new Map(current.opportunities.map((item) => [item.id, item]));
      for (const item of incoming.opportunities) merged.set(item.id, merged.has(item.id) ? mergeOpportunities(merged.get(item.id)!, item) : item);
      existing.set(incoming.id, sanitizeOpportunityWorkspace({ ...current, opportunities: [...merged.values()], searchProfiles: [...current.searchProfiles, ...incoming.searchProfiles], followedSources: [...current.followedSources, ...incoming.followedSources] }));
    }
    if (choice === 'skip') for (const incoming of pendingImport) if (!existing.has(incoming.id)) existing.set(incoming.id, incoming);
    store.replaceWorkspaces([...existing.values()]); setPendingImport(null); setMessage('Importación resuelta sin sobrescrituras silenciosas.');
  };

  const navigation = [
    ['dashboard', 'Resumen', LayoutDashboard], ['search', 'Buscar publicaciones', Search], ['inbox', 'Bandeja', Inbox], ['prepare', 'Preparar postulación', Send], ['sources', 'Fuentes', Users],
  ] as const;

  return <div className="flex h-full min-h-0 flex-col bg-slate-50" data-testid="opportunities-workspace">
    <div className="shrink-0 border-b border-slate-300 bg-white px-3 py-2 md:px-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-2 flex items-center gap-2"><BriefcaseBusiness size={18} className="text-teal-700" aria-hidden="true" /><strong className="text-sm text-slate-900">Oportunidades</strong></div>
        <select value={workspace.id} onChange={(event) => store.setActiveId(event.target.value)} className="h-8 min-w-48 border border-slate-300 bg-white px-2 text-xs" data-testid="opportunity-workspace-select">{store.workspaces.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
        <Button type="button" size="sm" variant="secondary" onClick={() => { const label = window.prompt('Nombre del nuevo workspace:', 'Nueva búsqueda'); if (label?.trim()) store.createWorkspace(label.trim(), selectedPresetId); }}>Nuevo</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => { const label = window.prompt('Nuevo nombre:', workspace.label); if (label?.trim()) save({ ...workspace, label: label.trim() }); }}>Renombrar</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => store.upsertWorkspace({ ...structuredClone(workspace), id: crypto.randomUUID(), label: `${workspace.label} (copia)`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })}>Duplicar</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => { if (window.confirm(`¿Eliminar "${workspace.label}" del navegador?`)) store.removeWorkspace(workspace.id); }}>Eliminar</Button>
        <label className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-500"><span className="hidden xl:inline">Comparar con</span><select value={comparisonPresetId} onChange={(event) => setComparisonPresetId(event.target.value)} className="h-8 max-w-52 border border-slate-300 bg-white px-2 text-xs font-normal normal-case text-slate-700"><option value="current">CV actual</option>{presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}</select></label>
        <span className={`ml-auto text-[10px] font-bold uppercase ${store.saveState === 'error' ? 'text-red-700' : 'text-slate-500'}`}>{store.saveState === 'saving' ? 'Guardando' : store.saveState === 'dirty' ? 'Cambios pendientes' : store.saveState === 'error' ? 'Error de guardado' : 'Guardado local'}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
        <Button type="button" size="sm" onClick={() => setShowCapture(true)} data-testid="add-opportunities"><Plus size={14} aria-hidden="true" /> Agregar publicaciones</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => backup(false)} data-testid="opportunity-backup"><DatabaseBackup size={14} aria-hidden="true" /> Backup</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => backup(true)}>Backup compacto</Button>
        <input ref={importRef} type="file" accept=".json,application/json" multiple className="hidden" onChange={readBackup} data-testid="opportunity-backup-import" />
        <Button type="button" size="sm" variant="secondary" onClick={() => importRef.current?.click()}><FileInput size={14} aria-hidden="true" /> Restaurar</Button>
        {store.isFileOnly(workspace.id) && <span className="text-[10px] font-bold text-amber-700">Solo lectura desde opportunities.local</span>}
      </div>
      {hasComparisonCV ? <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600" data-testid="opportunity-cv-context">
        <strong className="text-slate-800">CV para comparar: {comparisonPreset?.label || 'CV actualmente cargado'}</strong>
        <span>{comparisonCV.personalInfo.name}</span><span>{comparisonCV.personalInfo.title}</span>
        <span>{comparisonCV.experience.length} experiencia(s)</span><span>{comparisonCV.projects.length} proyecto(s)</span><span>{comparisonCV.skills.length} competencia(s)</span>
      </div> : <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-amber-200 bg-amber-50 px-2 py-2 text-xs text-amber-900" role="status">
        <strong>Primero cargá un CV desde el Editor.</strong><span>El workspace y la oportunidad se conservarán.</span>
        <Button type="button" size="sm" variant="secondary" onClick={() => { store.saveNow(); onGoToCV(); }}>Ir al Editor de CV</Button>
      </div>}
    </div>
    <nav className="shrink-0 overflow-x-auto border-b border-slate-300 bg-slate-100 px-2" aria-label="Secciones de Oportunidades"><div className="flex min-w-max">{navigation.map(([id, label, Icon]) => <button key={id} type="button" onClick={() => setView(id)} className={`flex h-10 items-center gap-2 border-b-2 px-3 text-xs font-bold ${view === id ? 'border-teal-700 bg-white text-slate-900' : 'border-transparent text-slate-600 hover:bg-white/60'}`} data-testid={`opportunity-view-${id}`}><Icon size={14} aria-hidden="true" />{label}</button>)}</div></nav>
    {showCapture && <CapturePanel workspace={workspace} onSave={save} onClose={() => setShowCapture(false)} onSelect={(id) => { selectOpportunity(id); setView('inbox'); }} onMessage={setMessage} />}
    {(message || store.error) && <div className={`shrink-0 border-b px-4 py-2 text-xs ${store.error ? 'border-red-200 bg-red-50 text-red-800' : 'border-teal-200 bg-teal-50 text-teal-900'}`} role="status">{store.error || message}<button type="button" className="ml-3 underline" onClick={() => { setMessage(''); store.setError(''); }}>Cerrar</button></div>}
    {store.recovery && <div className="shrink-0 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900"><strong>Recuperación limitada:</strong> {store.recovery.message}<Button type="button" size="sm" variant="secondary" className="ml-3" onClick={() => downloadOpportunityFile('opportunities-recovery.json', store.recovery?.raw ?? '', 'application/json')}>Descargar datos problemáticos</Button><Button type="button" size="sm" variant="secondary" className="ml-2" onClick={() => { store.setRecovery(null); store.saveNow(); setMessage('Se conservaron únicamente los workspaces válidos.'); }}>Conservar válidos</Button><Button type="button" size="sm" variant="secondary" className="ml-2" onClick={() => { if (window.confirm('¿Restablecer solo Oportunidades? El CV, presets y LinkedIn no se modificarán.')) { store.resetRadarData(); setMessage('Oportunidades se restableció con un workspace vacío.'); } }}>Restablecer Radar</Button></div>}
    <main className="min-h-0 flex-1 overflow-y-auto">
      {view === 'dashboard' && <DashboardPanel workspace={workspace} onOpen={(id) => { selectOpportunity(id); setView('inbox'); }} onAdd={() => setShowCapture(true)} onImport={() => importRef.current?.click()} onSearch={() => setView('search')} />}
      {view === 'search' && <SearchPanel workspace={workspace} onSave={save} onMessage={setMessage} />}
      {view === 'inbox' && <InboxPanel workspace={workspace} selectedId={selectedId} onSelect={selectOpportunity} onSave={save} onPrepare={prepareOpportunity} />}
      {view === 'prepare' && <PreparationPanel workspace={workspace} opportunityId={selectedId} currentCV={comparisonCV} sourcePresetId={comparisonPreset?.id ?? selectedPresetId} activeTheme={activeTheme} hasCV={hasComparisonCV} onGoToCV={() => { store.saveNow(); onGoToCV(); }} onSave={save} onSavePreset={onSavePreset} onAppliedAndNext={applyAndSelectNext} onBack={() => setView('inbox')} onMessage={setMessage} />}
      {view === 'sources' && <SourcesPanel workspace={workspace} onSave={save} />}
    </main>
    {pendingImport && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="opportunity-import-conflicts"><div className="w-full max-w-lg border border-slate-300 bg-white p-5 shadow-xl"><h2 id="opportunity-import-conflicts" className="text-base font-bold text-slate-900">Resolver conflictos de importación</h2><p className="mt-2 text-sm text-slate-600">El lote completo fue validado. Elegí cómo tratar IDs ya existentes.</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" onClick={() => resolveImport('replace')}>Reemplazar</Button><Button type="button" variant="secondary" onClick={() => resolveImport('copy')}>Importar como copia</Button><Button type="button" variant="secondary" onClick={() => resolveImport('merge')}>Fusionar</Button><Button type="button" variant="secondary" onClick={() => resolveImport('skip')}>Omitir existentes</Button><Button type="button" variant="secondary" onClick={() => setPendingImport(null)}>Cancelar</Button></div></div></div>}
    {foreignImport && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="opportunity-cv-import"><div className="w-full max-w-lg border border-slate-300 bg-white p-5 shadow-xl"><h2 id="opportunity-cv-import" className="text-base font-bold text-slate-900">Preset de CV detectado</h2><p className="mt-2 text-sm text-slate-600">Este archivo no es un workspace de Oportunidades. Podés cargarlo en el Editor para usarlo en la comparación.</p><div className="mt-4 flex gap-2"><Button type="button" onClick={() => { onLoadCvPreset(foreignImport.value, foreignImport.filename); setForeignImport(null); }}>Cargar en Editor</Button><Button type="button" variant="secondary" onClick={() => setForeignImport(null)}>Cancelar</Button></div></div></div>}
  </div>;
}
