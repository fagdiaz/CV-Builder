import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseLinkedInWorkspaceList } from '../model/schema';
import type { LinkedInPreferences, LinkedInWorkspace } from '../model/types';
import {
  LinkedInStorageError,
  loadActiveLinkedInWorkspaceId,
  loadLinkedInPreferences,
  loadLinkedInWorkspacesRecovering,
  resetLinkedInStorage,
  saveActiveLinkedInWorkspaceId,
  saveLinkedInPreferences,
  saveLinkedInWorkspaces,
  upsertLinkedInWorkspaces,
} from '../services/storage';

export type LocalSaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const loadInitialState = () => {
  try {
    const loaded = loadLinkedInWorkspacesRecovering();
    return { ...loaded, error: loaded.recovery?.message ?? '' };
  } catch (error) {
    return {
      workspaces: [] as LinkedInWorkspace[],
      recovery: null,
      error: error instanceof Error ? error.message : 'No se pudieron restaurar los workspaces.',
    };
  }
};

export const useLinkedInWorkspaces = () => {
  const initial = useMemo(loadInitialState, []);
  const [browserWorkspaces, setBrowserWorkspaces] = useState(initial.workspaces);
  const [fileWorkspaces, setFileWorkspaces] = useState<LinkedInWorkspace[]>([]);
  const [activeId, setActiveIdState] = useState(loadActiveLinkedInWorkspaceId);
  const [saveState, setSaveState] = useState<LocalSaveState>(initial.error ? 'error' : 'idle');
  const [error, setError] = useState(initial.error);
  const [recovery, setRecovery] = useState(initial.recovery);
  const [preferences, setPreferencesState] = useState(loadLinkedInPreferences);
  const initialized = useRef(false);
  const skipNextAutosave = useRef(false);
  const skipNextActiveSave = useRef(false);
  const browserWorkspacesRef = useRef(browserWorkspaces);
  const saveStateRef = useRef(saveState);

  useEffect(() => {
    browserWorkspacesRef.current = browserWorkspaces;
    saveStateRef.current = saveState;
  }, [browserWorkspaces, saveState]);

  const workspaces = useMemo(
    () => upsertLinkedInWorkspaces(fileWorkspaces, browserWorkspaces),
    [browserWorkspaces, fileWorkspaces],
  );
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? workspaces[0];

  useEffect(() => {
    let cancelled = false;
    const loadFiles = async () => {
      try {
        const response = await fetch('/api/local-linkedin-workspaces', { cache: 'no-store' });
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
        const payload = await response.json() as { workspaces?: unknown };
        const parsed = parseLinkedInWorkspaceList(payload.workspaces ?? []);
        if (!cancelled) setFileWorkspaces(parsed);
      } catch {
        if (!cancelled) setError('El runtime local de LinkedIn no está disponible. Podés continuar con backups descargables.');
      }
    };
    void loadFiles();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (activeWorkspace && activeWorkspace.id !== activeId) setActiveIdState(activeWorkspace.id);
  }, [activeId, activeWorkspace]);

  useEffect(() => {
    if (skipNextActiveSave.current) {
      skipNextActiveSave.current = false;
      return;
    }
    try {
      saveActiveLinkedInWorkspaceId(activeWorkspace?.id ?? '');
    } catch (storageError) {
      setError(storageError instanceof Error ? storageError.message : 'No se pudo recordar el workspace activo.');
    }
  }, [activeWorkspace?.id]);

  const persistWorkspaces = useCallback((workspacesToSave: LinkedInWorkspace[]) => {
    try {
      saveLinkedInWorkspaces(workspacesToSave);
      saveStateRef.current = 'saved';
      setSaveState('saved');
      setError('');
      return true;
    } catch (storageError) {
      saveStateRef.current = 'error';
      setSaveState('error');
      setError(storageError instanceof LinkedInStorageError ? storageError.message : 'No se pudo guardar localmente.');
      return false;
    }
  }, []);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      return;
    }
    if (skipNextAutosave.current) {
      skipNextAutosave.current = false;
      return;
    }
    setSaveState('dirty');
    saveStateRef.current = 'dirty';
    const delay = activeWorkspace?.settings.autosaveDelayMs ?? 600;
    const timeout = window.setTimeout(() => {
      setSaveState('saving');
      saveStateRef.current = 'saving';
      persistWorkspaces(browserWorkspaces);
    }, delay);
    return () => window.clearTimeout(timeout);
  }, [activeWorkspace?.settings.autosaveDelayMs, browserWorkspaces, persistWorkspaces]);

  useEffect(() => {
    const flushIfNeeded = () => {
      if (saveStateRef.current === 'dirty' || saveStateRef.current === 'saving') {
        return persistWorkspaces(browserWorkspacesRef.current);
      }
      return saveStateRef.current !== 'error';
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flushIfNeeded();
    };
    const warnOnUnsaved = (event: BeforeUnloadEvent) => {
      if (!flushIfNeeded()) event.preventDefault();
    };
    document.addEventListener('visibilitychange', flushWhenHidden);
    window.addEventListener('beforeunload', warnOnUnsaved);
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden);
      window.removeEventListener('beforeunload', warnOnUnsaved);
    };
  }, [persistWorkspaces]);

  const setActiveId = useCallback((id: string) => {
    if (!persistWorkspaces(browserWorkspacesRef.current)) return false;
    setActiveIdState(id);
    return true;
  }, [persistWorkspaces]);

  const upsertWorkspace = useCallback((workspace: LinkedInWorkspace) => {
    const updated = { ...workspace, updatedAt: new Date().toISOString() };
    setBrowserWorkspaces((current) => {
      const next = upsertLinkedInWorkspaces(current, [updated]);
      browserWorkspacesRef.current = next;
      return next;
    });
    setActiveIdState(updated.id);
    return updated;
  }, []);

  const createWorkspace = useCallback((workspace: LinkedInWorkspace) => {
    const created = { ...workspace, updatedAt: new Date().toISOString() };
    const next = upsertLinkedInWorkspaces(browserWorkspacesRef.current, [created]);
    if (!persistWorkspaces(next)) return false;
    browserWorkspacesRef.current = next;
    setBrowserWorkspaces(next);
    setActiveIdState(created.id);
    return true;
  }, [persistWorkspaces]);

  const removeWorkspace = useCallback((id: string) => {
    const next = browserWorkspacesRef.current.filter((workspace) => workspace.id !== id);
    if (!persistWorkspaces(next)) return false;
    browserWorkspacesRef.current = next;
    setBrowserWorkspaces(next);
    setActiveIdState((current) => current === id ? '' : current);
    return true;
  }, [persistWorkspaces]);

  const importWorkspaces = useCallback((incoming: LinkedInWorkspace[]) => {
    const next = upsertLinkedInWorkspaces(browserWorkspacesRef.current, incoming);
    if (!persistWorkspaces(next)) return false;
    browserWorkspacesRef.current = next;
    setBrowserWorkspaces(next);
    if (incoming[0]) setActiveIdState(incoming[0].id);
    return true;
  }, [persistWorkspaces]);

  const saveNow = useCallback(() => persistWorkspaces(browserWorkspacesRef.current), [persistWorkspaces]);

  const discardRecoveredData = useCallback(() => {
    if (!persistWorkspaces(browserWorkspacesRef.current)) return false;
    setRecovery(null);
    setError('');
    return true;
  }, [persistWorkspaces]);

  const resetAssistantData = useCallback(() => {
    try {
      resetLinkedInStorage();
      skipNextAutosave.current = true;
      skipNextActiveSave.current = true;
      browserWorkspacesRef.current = [];
      setBrowserWorkspaces([]);
      setFileWorkspaces([]);
      setActiveIdState('');
      setPreferencesState(loadLinkedInPreferences());
      setRecovery(null);
      setError('');
      saveStateRef.current = 'idle';
      setSaveState('idle');
      return true;
    } catch (storageError) {
      setError(storageError instanceof Error ? storageError.message : 'No se pudo restablecer el Asistente LinkedIn.');
      return false;
    }
  }, []);

  const setPreferences = useCallback((changes: Partial<LinkedInPreferences>) => {
    setPreferencesState((current) => {
      if (Object.entries(changes).every(([key, value]) => current[key as keyof LinkedInPreferences] === value)) {
        return current;
      }
      const next = { ...current, ...changes };
      try {
        saveLinkedInPreferences(next);
      } catch (storageError) {
        setError(storageError instanceof Error ? storageError.message : 'No se pudieron guardar las preferencias.');
        return current;
      }
      return next;
    });
  }, []);

  const isFileOnly = useCallback((id: string) => (
    fileWorkspaces.some((workspace) => workspace.id === id)
    && !browserWorkspaces.some((workspace) => workspace.id === id)
  ), [browserWorkspaces, fileWorkspaces]);

  return {
    workspaces,
    browserWorkspaces,
    activeWorkspace,
    activeId: activeWorkspace?.id ?? activeId,
    saveState,
    error,
    recovery,
    preferences,
    setError,
    setPreferences,
    setActiveId,
    upsertWorkspace,
    createWorkspace,
    saveWorkspaceNow: createWorkspace,
    removeWorkspace,
    importWorkspaces,
    saveNow,
    discardRecoveredData,
    resetAssistantData,
    isFileOnly,
  };
};
