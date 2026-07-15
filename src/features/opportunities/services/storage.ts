import { OPPORTUNITY_LIMITS, parseOpportunityWorkspace, parseOpportunityWorkspaceList, sanitizeOpportunityPreferences, sanitizeOpportunityWorkspace } from '../model/schema';
import type { OpportunityPreferences, OpportunityWorkspace } from '../model/types';

export const OPPORTUNITY_WORKSPACES_STORAGE_KEY = 'cv_builder_opportunity_workspaces_v1';
export const ACTIVE_OPPORTUNITY_WORKSPACE_STORAGE_KEY = 'cv_builder_active_opportunity_workspace_v1';
export const OPPORTUNITY_PREFERENCES_STORAGE_KEY = 'cv_builder_opportunity_preferences_v1';

export class OpportunityStorageError extends Error {
  constructor(public code: 'corrupt' | 'quota' | 'unavailable', message: string) { super(message); this.name = 'OpportunityStorageError'; }
}

export const loadOpportunityWorkspacesRecovering = () => {
  const raw = localStorage.getItem(OPPORTUNITY_WORKSPACES_STORAGE_KEY);
  if (!raw) return { workspaces: [] as OpportunityWorkspace[], recovery: null as null | { raw: string; rejectedCount: number; message: string } };
  let source: unknown;
  try { source = JSON.parse(raw) as unknown; } catch {
    return { workspaces: [], recovery: { raw, rejectedCount: 1, message: 'El almacenamiento de Oportunidades contiene JSON inválido.' } };
  }
  const root = source && typeof source === 'object' && !Array.isArray(source) ? source as Record<string, unknown> : {};
  const items = Array.isArray(source) ? source : Array.isArray(root.workspaces) ? root.workspaces : [source];
  const workspaces: OpportunityWorkspace[] = [];
  const rejected: unknown[] = [];
  const ids = new Set<string>();
  for (const item of items.slice(0, OPPORTUNITY_LIMITS.workspaces)) {
    try { const workspace = parseOpportunityWorkspace(item); if (ids.has(workspace.id)) throw new Error('ID duplicado'); ids.add(workspace.id); workspaces.push(workspace); } catch { rejected.push(item); }
  }
  return { workspaces, recovery: rejected.length ? { raw: JSON.stringify({ rejectedWorkspaces: rejected }, null, 2), rejectedCount: rejected.length, message: `${rejected.length} workspace(s) corrupto(s) fueron aislados.` } : null };
};

export const saveOpportunityWorkspaces = (workspaces: OpportunityWorkspace[]) => {
  const serialized = JSON.stringify(workspaces.slice(0, OPPORTUNITY_LIMITS.workspaces).map(sanitizeOpportunityWorkspace));
  if (new TextEncoder().encode(serialized).byteLength > OPPORTUNITY_LIMITS.serializedBytes) throw new OpportunityStorageError('quota', 'Los workspaces superan 4 MB. Exportá un backup y archivá datos antiguos.');
  try { localStorage.setItem(OPPORTUNITY_WORKSPACES_STORAGE_KEY, serialized); } catch (error) {
    throw new OpportunityStorageError(error instanceof DOMException && error.name === 'QuotaExceededError' ? 'quota' : 'unavailable', 'No se pudo guardar Oportunidades. Exportá un backup antes de continuar.');
  }
};

export const upsertOpportunityWorkspaces = (current: OpportunityWorkspace[], incoming: OpportunityWorkspace[]) => {
  const values = new Map(current.map((workspace) => [workspace.id, workspace]));
  for (const workspace of incoming) values.set(workspace.id, workspace);
  return [...values.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)).slice(0, OPPORTUNITY_LIMITS.workspaces);
};

export const loadActiveOpportunityWorkspaceId = () => localStorage.getItem(ACTIVE_OPPORTUNITY_WORKSPACE_STORAGE_KEY) ?? '';
export const saveActiveOpportunityWorkspaceId = (value: string) => localStorage.setItem(ACTIVE_OPPORTUNITY_WORKSPACE_STORAGE_KEY, value);
export const loadOpportunityPreferences = () => { try { const raw = localStorage.getItem(OPPORTUNITY_PREFERENCES_STORAGE_KEY); return raw ? sanitizeOpportunityPreferences(JSON.parse(raw)) : sanitizeOpportunityPreferences({}); } catch { return sanitizeOpportunityPreferences({}); } };
export const saveOpportunityPreferences = (value: OpportunityPreferences) => localStorage.setItem(OPPORTUNITY_PREFERENCES_STORAGE_KEY, JSON.stringify(sanitizeOpportunityPreferences(value)));
export const resetOpportunityStorage = () => { localStorage.removeItem(OPPORTUNITY_WORKSPACES_STORAGE_KEY); localStorage.removeItem(ACTIVE_OPPORTUNITY_WORKSPACE_STORAGE_KEY); localStorage.removeItem(OPPORTUNITY_PREFERENCES_STORAGE_KEY); };
export const parseOpportunityImportBackup = (value: string) => parseOpportunityWorkspaceList(value);

export const safeOpportunityFilename = (value: string, fallback = 'oportunidades.json') => {
  const withoutControls = Array.from(value).map((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127 ? '-' : character;
  }).join('');
  return withoutControls.replace(/[<>:"/\\|?*]+/gu, '-').replace(/\.{2,}/gu, '.').replace(/^[.\s-]+|[.\s-]+$/gu, '').slice(0, 160) || fallback;
};

export const downloadOpportunityFile = (filename: string, content: string, type: string) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  try { anchor.href = url; anchor.download = safeOpportunityFilename(filename); anchor.rel = 'noopener'; document.body.appendChild(anchor); anchor.click(); return true; }
  catch { return false; } finally { anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 0); }
};
