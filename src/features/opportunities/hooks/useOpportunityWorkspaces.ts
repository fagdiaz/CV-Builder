import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseOpportunityWorkspaceList } from '../model/schema';
import type { OpportunityPreferences, OpportunityWorkspace } from '../model/types';
import { createOpportunityWorkspace } from '../model/workspace';
import {
  loadActiveOpportunityWorkspaceId, loadOpportunityPreferences, loadOpportunityWorkspacesRecovering,
  resetOpportunityStorage, saveActiveOpportunityWorkspaceId, saveOpportunityPreferences, saveOpportunityWorkspaces,
  upsertOpportunityWorkspaces,
} from '../services/storage';

export type OpportunitySaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export const useOpportunityWorkspaces = () => {
  const initial = useMemo(() => loadOpportunityWorkspacesRecovering(), []);
  const [browserWorkspaces, setBrowserWorkspaces] = useState<OpportunityWorkspace[]>(() => initial.workspaces.length ? initial.workspaces : [createOpportunityWorkspace()]);
  const [fileWorkspaces, setFileWorkspaces] = useState<OpportunityWorkspace[]>([]);
  const [activeId, setActiveIdState] = useState(loadActiveOpportunityWorkspaceId);
  const [preferences, setPreferencesState] = useState(loadOpportunityPreferences);
  const [saveState, setSaveState] = useState<OpportunitySaveState>(initial.recovery ? 'error' : 'idle');
  const [error, setError] = useState(initial.recovery?.message ?? '');
  const [recovery, setRecovery] = useState(initial.recovery);
  const initialized = useRef(false);
  const currentRef = useRef(browserWorkspaces);
  const saveRef = useRef(saveState);
  useEffect(() => { currentRef.current = browserWorkspaces; saveRef.current = saveState; }, [browserWorkspaces, saveState]);

  const workspaces = useMemo(() => upsertOpportunityWorkspaces(fileWorkspaces, browserWorkspaces), [fileWorkspaces, browserWorkspaces]);
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? workspaces[0];

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/local-opportunity-workspaces', { cache: 'no-store' }).then(async (response) => {
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
      const payload = await response.json() as { workspaces?: unknown };
      if (!cancelled) setFileWorkspaces(parseOpportunityWorkspaceList(payload.workspaces ?? []));
    }).catch(() => { if (!cancelled) setError('No se pudieron cargar workspaces desde opportunities.local. El navegador sigue disponible.'); });
    return () => { cancelled = true; };
  }, []);

  const persist = useCallback((values: OpportunityWorkspace[]) => {
    try { saveOpportunityWorkspaces(values); setSaveState('saved'); saveRef.current = 'saved'; setError(''); return true; }
    catch (storageError) { setSaveState('error'); saveRef.current = 'error'; setError(storageError instanceof Error ? storageError.message : 'No se pudo guardar.'); return false; }
  }, []);

  useEffect(() => {
    if (!initialized.current) { initialized.current = true; persist(browserWorkspaces); return; }
    setSaveState('dirty'); saveRef.current = 'dirty';
    const timeout = window.setTimeout(() => { setSaveState('saving'); persist(browserWorkspaces); }, activeWorkspace?.settings.autosaveDelayMs ?? 650);
    return () => window.clearTimeout(timeout);
  }, [activeWorkspace?.settings.autosaveDelayMs, browserWorkspaces, persist]);

  useEffect(() => {
    if (!activeWorkspace) return;
    setActiveIdState(activeWorkspace.id);
    try { saveActiveOpportunityWorkspaceId(activeWorkspace.id); } catch { setError('No se pudo recordar el workspace activo.'); }
  }, [activeWorkspace]);

  useEffect(() => {
    const flush = () => { if (saveRef.current === 'dirty' || saveRef.current === 'saving') persist(currentRef.current); };
    const visibility = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', visibility); window.addEventListener('beforeunload', flush);
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('beforeunload', flush); };
  }, [persist]);

  useEffect(() => () => {
    if (saveRef.current !== 'dirty' && saveRef.current !== 'saving') return;
    try { saveOpportunityWorkspaces(currentRef.current); } catch { /* El error visible previo se conserva al volver al módulo. */ }
  }, []);

  const upsertWorkspace = useCallback((workspace: OpportunityWorkspace, activate = true) => {
    const nextWorkspace = { ...workspace, updatedAt: new Date().toISOString() };
    setBrowserWorkspaces((current) => {
      const next = upsertOpportunityWorkspaces(current, [nextWorkspace]);
      currentRef.current = next;
      return next;
    });
    if (activate) setActiveIdState(nextWorkspace.id);
    return nextWorkspace;
  }, []);
  const createWorkspace = useCallback((label: string, sourcePresetId = '') => upsertWorkspace(createOpportunityWorkspace(label, sourcePresetId)), [upsertWorkspace]);
  const removeWorkspace = useCallback((workspaceId: string) => {
    const next = currentRef.current.filter((workspace) => workspace.id !== workspaceId);
    const safeNext = next.length ? next : [createOpportunityWorkspace()];
    if (!persist(safeNext)) return false;
    currentRef.current = safeNext; setBrowserWorkspaces(safeNext); setActiveIdState(safeNext[0].id); return true;
  }, [persist]);
  const replaceWorkspaces = useCallback((incoming: OpportunityWorkspace[]) => {
    if (!persist(incoming)) return false; currentRef.current = incoming; setBrowserWorkspaces(incoming); setActiveIdState(incoming[0]?.id ?? ''); return true;
  }, [persist]);
  const importWorkspaces = useCallback((incoming: OpportunityWorkspace[]) => {
    const next = upsertOpportunityWorkspaces(currentRef.current, incoming); if (!persist(next)) return false; currentRef.current = next; setBrowserWorkspaces(next); setActiveIdState(incoming[0]?.id ?? ''); return true;
  }, [persist]);
  const setPreferences = useCallback((changes: Partial<OpportunityPreferences>) => {
    setPreferencesState((current) => { const next = { ...current, ...changes }; try { saveOpportunityPreferences(next); return next; } catch { setError('No se guardaron las preferencias.'); return current; } });
  }, []);
  const setActiveId = useCallback((workspaceId: string) => { if (!persist(currentRef.current)) return false; setActiveIdState(workspaceId); return true; }, [persist]);
  const resetRadarData = useCallback(() => {
    try {
      resetOpportunityStorage();
      const fresh = createOpportunityWorkspace();
      currentRef.current = [fresh];
      setBrowserWorkspaces([fresh]); setFileWorkspaces([]); setActiveIdState(fresh.id);
      setPreferencesState(loadOpportunityPreferences()); setRecovery(null); setError(''); setSaveState('idle'); saveRef.current = 'idle';
      return true;
    } catch {
      setError('No se pudo restablecer Oportunidades. El CV y LinkedIn no fueron modificados.');
      return false;
    }
  }, []);

  return {
    workspaces, browserWorkspaces, activeWorkspace, activeId: activeWorkspace?.id ?? '', preferences, saveState, error, recovery,
    setError, setRecovery, setPreferences, setActiveId, upsertWorkspace, createWorkspace, removeWorkspace, replaceWorkspaces, importWorkspaces,
    resetRadarData, saveNow: () => persist(currentRef.current), isFileOnly: (workspaceId: string) => fileWorkspaces.some((item) => item.id === workspaceId) && !browserWorkspaces.some((item) => item.id === workspaceId),
  };
};
