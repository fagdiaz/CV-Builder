import { createLinkedInId, profileSectionHasContent, sanitizeLinkedInWorkspace } from './schema';
import type {
  LinkedInChangeHistory,
  LinkedInProfileSnapshot,
  LinkedInProfileSection,
  LinkedInSection,
  LinkedInStepStatus,
  LinkedInUpdateStep,
  LinkedInWorkspace,
} from './types';

export const workspaceProgress = (workspace: LinkedInWorkspace) => {
  const actionable = workspace.steps.filter((step) => step.section !== 'alignment');
  const completed = actionable.filter((step) => step.status === 'applied' || step.status === 'skipped').length;
  return {
    completed,
    total: actionable.length,
    pending: actionable.length - completed,
    percentage: actionable.length ? Math.round((completed / actionable.length) * 100) : 0,
  };
};

export const nextPendingStep = (workspace: LinkedInWorkspace, currentStepId = '') => {
  const startIndex = Math.max(0, workspace.steps.findIndex((step) => step.id === currentStepId) + 1);
  return workspace.steps.slice(startIndex).find((step) => step.status !== 'applied' && step.status !== 'skipped')
    ?? workspace.steps.find((step) => step.status !== 'applied' && step.status !== 'skipped');
};

export const updateWorkspaceStep = (
  workspace: LinkedInWorkspace,
  stepId: string,
  status: LinkedInStepStatus,
  notes?: string,
) => {
  const now = new Date().toISOString();
  return sanitizeLinkedInWorkspace({
    ...workspace,
    updatedAt: now,
    steps: workspace.steps.map((step) => step.id === stepId ? {
      ...step,
      status,
      ...(notes !== undefined ? { notes } : {}),
      ...(status === 'copied' ? { lastCopiedAt: now } : {}),
      ...(status === 'applied' ? { appliedAt: now } : {}),
      ...(status === 'skipped' ? { skippedAt: now } : {}),
    } : step),
  });
};

export const appendWorkspaceHistory = (
  workspace: LinkedInWorkspace,
  entry: Omit<LinkedInChangeHistory, 'id' | 'createdAt' | 'workspaceId'>,
) => sanitizeLinkedInWorkspace({
  ...workspace,
  updatedAt: new Date().toISOString(),
  history: [
    ...workspace.history,
    {
      ...entry,
      id: createLinkedInId('history'),
      createdAt: new Date().toISOString(),
      workspaceId: workspace.id,
    },
  ].slice(-workspace.settings.historyLimit),
});

const replaceById = <T extends { id: string }>(current: T[], draft: T[], ids: Set<string>) => {
  const incoming = new Map(draft.filter((item) => ids.has(item.id)).map((item) => [item.id, item]));
  const replaced = current.map((item) => incoming.get(item.id) ?? item);
  const existing = new Set(replaced.map((item) => item.id));
  for (const item of incoming.values()) {
    if (!existing.has(item.id)) replaced.push(item);
  }
  return replaced;
};

const snapshotSummary = (profile: LinkedInProfileSnapshot, section: LinkedInSection, ids: Set<string>) => {
  if (section === 'headline') return profile.headline.text;
  if (section === 'about') return profile.about.text;
  if (section === 'experience') return profile.experience.filter((item) => ids.has(item.id)).map((item) => item.proposedDescription || item.description).join('\n\n');
  if (section === 'education') return profile.education.filter((item) => ids.has(item.id)).map((item) => item.description).join('\n\n');
  if (section === 'projects') return profile.projects.filter((item) => ids.has(item.id)).map((item) => item.description).join('\n\n');
  if (section === 'skills') return profile.skills.filter((item) => item.visible).map((item) => item.name).join(', ');
  if (section === 'featured') return profile.featured.filter((item) => ids.has(item.id)).map((item) => item.title).join(', ');
  if (section === 'posts') return profile.posts.filter((item) => ids.has(item.id)).map((item) => item.body).join('\n\n');
  return '';
};

export const takeAppliedDraftAsCurrent = (workspace: LinkedInWorkspace) => {
  const appliedBySection = new Map<LinkedInSection, Set<string>>();
  for (const step of workspace.steps.filter((item) => item.status === 'applied')) {
    const ids = appliedBySection.get(step.section) ?? new Set<string>();
    if (step.entityId) ids.add(step.entityId);
    appliedBySection.set(step.section, ids);
  }

  let current = structuredClone(workspace.current);
  const snapshotVerification = structuredClone(workspace.snapshotVerification);
  const history: LinkedInChangeHistory[] = [...workspace.history];
  const now = new Date().toISOString();
  const sections = Array.from(appliedBySection.keys());
  for (const section of sections) {
    if (section === 'alignment') continue;
    let ids = appliedBySection.get(section) ?? new Set<string>();
    if (section === 'experience') ids = new Set(workspace.draft.experience.filter((item) => ids.has(item.id)).map((item) => item.id));
    if (section === 'education') ids = new Set(workspace.draft.education.filter((item) => ids.has(item.id)).map((item) => item.id));
    if (section === 'projects') ids = new Set(workspace.draft.projects.filter((item) => ids.has(item.id)).map((item) => item.id));
    if (section === 'featured') ids = new Set(workspace.draft.featured.filter((item) => ids.has(item.id)).map((item) => item.id));
    if (section === 'posts') ids = new Set(workspace.draft.posts.filter((item) => ids.has(item.id)).map((item) => item.id));
    if (['experience', 'education', 'projects', 'featured', 'posts'].includes(section) && ids.size === 0) continue;
    const previousText = snapshotSummary(current, section, ids);
    if (section === 'headline') {
      current = { ...current, headline: structuredClone(workspace.draft.headline) };
    } else if (section === 'about') {
      current = { ...current, about: structuredClone(workspace.draft.about) };
    } else if (section === 'experience') {
      current = { ...current, experience: replaceById(current.experience, workspace.draft.experience, ids) };
    } else if (section === 'education') {
      current = { ...current, education: replaceById(current.education, workspace.draft.education, ids) };
    } else if (section === 'projects') {
      current = { ...current, projects: replaceById(current.projects, workspace.draft.projects, ids) };
    } else if (section === 'skills') {
      current = { ...current, skills: structuredClone(workspace.draft.skills), languages: structuredClone(workspace.draft.languages) };
    } else if (section === 'featured') {
      current = { ...current, featured: replaceById(current.featured, workspace.draft.featured, ids) };
    } else if (section === 'posts') {
      current = { ...current, posts: replaceById(current.posts, workspace.draft.posts, ids) };
    }
    snapshotVerification[section as LinkedInProfileSection] = profileSectionHasContent(current, section as LinkedInProfileSection)
      ? 'verified'
      : 'empty';
    history.push({
      id: createLinkedInId('history'),
      createdAt: now,
      section,
      entityId: Array.from(ids).join(','),
      previousText,
      nextText: snapshotSummary(workspace.draft, section, ids),
      reason: 'El usuario confirmó que los pasos aplicados pasan a ser el estado actual.',
      source: 'Asistente LinkedIn',
      status: 'applied',
      workspaceId: workspace.id,
    });
  }

  return sanitizeLinkedInWorkspace({
    ...workspace,
    current,
    snapshotVerification,
    history: history.slice(-workspace.settings.historyLimit),
    updatedAt: now,
  });
};

export const duplicateLinkedInWorkspace = (workspace: LinkedInWorkspace, label: string) => {
  const now = new Date().toISOString();
  return sanitizeLinkedInWorkspace({
    ...structuredClone(workspace),
    id: createLinkedInId('linkedin'),
    label,
    createdAt: now,
    updatedAt: now,
    steps: workspace.steps.map((step: LinkedInUpdateStep) => ({
      ...step,
      id: createLinkedInId('step'),
      status: step.status === 'applied' || step.status === 'skipped' ? 'ready' : step.status,
      appliedAt: '',
      skippedAt: '',
    })),
    history: [],
  });
};

export const copyImportedLinkedInWorkspace = (workspace: LinkedInWorkspace) => {
  const now = new Date().toISOString();
  return sanitizeLinkedInWorkspace({
    ...structuredClone(workspace),
    id: createLinkedInId('linkedin'),
    label: `${workspace.label} - copia importada`,
    createdAt: now,
    updatedAt: now,
  });
};
