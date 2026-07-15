import {
  LINKEDIN_STORAGE_LIMITS,
  parseLinkedInWorkspace,
  parseLinkedInWorkspaceList,
  sanitizeLinkedInPreferences,
  sanitizeLinkedInWorkspace,
} from '../model/schema';
import type { LinkedInPreferences, LinkedInWorkspace } from '../model/types';

export const LINKEDIN_WORKSPACES_STORAGE_KEY = 'cv_builder_linkedin_workspaces_v1';
export const ACTIVE_LINKEDIN_WORKSPACE_STORAGE_KEY = 'cv_builder_active_linkedin_workspace_v1';
export const LINKEDIN_PREFERENCES_STORAGE_KEY = 'cv_builder_linkedin_preferences_v1';

export interface LinkedInStorageRecovery {
  raw: string;
  rejectedCount: number;
  message: string;
}

export type LinkedInStorageErrorCode = 'invalid-json' | 'quota' | 'storage-unavailable' | 'workspace-corrupt';

export class LinkedInStorageError extends Error {
  code: LinkedInStorageErrorCode;

  constructor(code: LinkedInStorageErrorCode, message: string) {
    super(message);
    this.name = 'LinkedInStorageError';
    this.code = code;
  }
}

const defaultPreferences: LinkedInPreferences = {
  version: 1,
  lastSection: 'headline',
  compactNavigation: false,
  lastView: 'profile',
  lastStepId: '',
  stepFilter: 'all',
};

export const loadLinkedInWorkspaces = (): LinkedInWorkspace[] => {
  const raw = localStorage.getItem(LINKEDIN_WORKSPACES_STORAGE_KEY);
  if (!raw) return [];
  try {
    return parseLinkedInWorkspaceList(raw);
  } catch (error) {
    throw new LinkedInStorageError(
      'workspace-corrupt',
      error instanceof Error ? error.message : 'Los workspaces guardados están dañados.',
    );
  }
};

export const loadLinkedInWorkspacesRecovering = (): {
  workspaces: LinkedInWorkspace[];
  recovery: LinkedInStorageRecovery | null;
} => {
  const raw = localStorage.getItem(LINKEDIN_WORKSPACES_STORAGE_KEY);
  if (!raw) return { workspaces: [], recovery: null };
  let source: unknown;
  try {
    source = JSON.parse(raw) as unknown;
  } catch {
    return {
      workspaces: [],
      recovery: { raw, rejectedCount: 1, message: 'El almacenamiento del Asistente LinkedIn contiene JSON inválido.' },
    };
  }
  const record = source && typeof source === 'object' && !Array.isArray(source)
    ? source as Record<string, unknown>
    : {};
  const items = Array.isArray(source)
    ? source
    : Array.isArray(record.workspaces)
      ? record.workspaces
      : [source];
  const workspaces: LinkedInWorkspace[] = [];
  const rejected: unknown[] = [];
  const used = new Set<string>();
  for (const item of items.slice(0, LINKEDIN_STORAGE_LIMITS.workspaces)) {
    try {
      const workspace = parseLinkedInWorkspace(item);
      if (used.has(workspace.id)) throw new Error('ID duplicado.');
      used.add(workspace.id);
      workspaces.push(workspace);
    } catch {
      rejected.push(item);
    }
  }
  return {
    workspaces,
    recovery: rejected.length > 0
      ? {
          raw: JSON.stringify({ rejectedWorkspaces: rejected }, null, 2),
          rejectedCount: rejected.length,
          message: `${rejected.length} workspace(s) corrupto(s) fueron aislados; los datos válidos permanecen disponibles.`,
        }
      : null,
  };
};

export const resetLinkedInStorage = () => {
  try {
    localStorage.removeItem(LINKEDIN_WORKSPACES_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_LINKEDIN_WORKSPACE_STORAGE_KEY);
    localStorage.removeItem(LINKEDIN_PREFERENCES_STORAGE_KEY);
  } catch {
    throw new LinkedInStorageError('storage-unavailable', 'No se pudieron restablecer los datos locales del Asistente LinkedIn.');
  }
};

export const saveLinkedInWorkspaces = (workspaces: LinkedInWorkspace[]) => {
  const sanitized = workspaces
    .slice(0, LINKEDIN_STORAGE_LIMITS.workspaces)
    .map((workspace) => sanitizeLinkedInWorkspace(workspace));
  const serialized = JSON.stringify(sanitized);
  if (new TextEncoder().encode(serialized).byteLength > LINKEDIN_STORAGE_LIMITS.serializedBytes) {
    throw new LinkedInStorageError('quota', 'Los workspaces superan el límite local. Exportá un backup y eliminá datos antiguos.');
  }
  try {
    localStorage.setItem(LINKEDIN_WORKSPACES_STORAGE_KEY, serialized);
  } catch (error) {
    const quota = error instanceof DOMException && error.name === 'QuotaExceededError';
    throw new LinkedInStorageError(
      quota ? 'quota' : 'storage-unavailable',
      quota
        ? 'El navegador no tiene espacio suficiente. Exportá un backup antes de continuar.'
        : 'No se pudo guardar en el almacenamiento local del navegador.',
    );
  }
};

export const loadActiveLinkedInWorkspaceId = () => (
  localStorage.getItem(ACTIVE_LINKEDIN_WORKSPACE_STORAGE_KEY) ?? ''
);

export const saveActiveLinkedInWorkspaceId = (id: string) => {
  try {
    localStorage.setItem(ACTIVE_LINKEDIN_WORKSPACE_STORAGE_KEY, id);
  } catch {
    throw new LinkedInStorageError('storage-unavailable', 'No se pudo recordar el workspace activo.');
  }
};

export const loadLinkedInPreferences = () => {
  try {
    const raw = localStorage.getItem(LINKEDIN_PREFERENCES_STORAGE_KEY);
    return raw ? sanitizeLinkedInPreferences(JSON.parse(raw) as unknown) : defaultPreferences;
  } catch {
    return defaultPreferences;
  }
};

export const saveLinkedInPreferences = (preferences: LinkedInPreferences) => {
  try {
    localStorage.setItem(
      LINKEDIN_PREFERENCES_STORAGE_KEY,
      JSON.stringify(sanitizeLinkedInPreferences(preferences)),
    );
  } catch {
    throw new LinkedInStorageError('storage-unavailable', 'No se pudieron guardar las preferencias de LinkedIn.');
  }
};

export const upsertLinkedInWorkspaces = (
  current: LinkedInWorkspace[],
  incoming: LinkedInWorkspace[],
) => {
  const merged = new Map(current.map((workspace) => [workspace.id, workspace]));
  for (const workspace of incoming) merged.set(workspace.id, workspace);
  return Array.from(merged.values())
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, LINKEDIN_STORAGE_LIMITS.workspaces);
};

export const safeDownloadFilename = (value: string, fallback = 'linkedin-export.txt') => {
  const withoutControls = Array.from(value).map((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127 ? '-' : character;
  }).join('');
  const sanitized = withoutControls
    .replace(/[<>:"/\\|?*]+/gu, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .slice(0, 160);
  return sanitized || fallback;
};

export const downloadLocalFile = (filename: string, content: string, type: string) => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = safeDownloadFilename(filename);
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    return true;
  } catch {
    return false;
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
};
