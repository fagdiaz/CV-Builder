import type { CVData } from '../../../types/resume';
import type { Opportunity, OpportunityHistoryEntry, OpportunitySearchProfile, OpportunityStatus, OpportunityWorkspace } from './types';
import { DEFAULT_PRIORITY_WEIGHTS, calculateOpportunityPriority } from '../utils/priority';

const initialSearchProfiles = (): OpportunitySearchProfile[] => [
  {
    id: crypto.randomUUID(), label: '.NET trainee / junior', roleFamily: 'dotnet', queries: [
      { id: crypto.randomUUID(), label: 'Publicaciones en español', active: true, searchUrl: 'https://www.linkedin.com/', lastReviewedAt: '', query: '("buscamos" OR "búsqueda" OR "vacante" OR "sumate" OR "oportunidad") (".NET" OR "C#" OR "ASP.NET Core") (trainee OR junior OR jr)' },
      { id: crypto.randomUUID(), label: 'Posts in English', active: true, searchUrl: 'https://www.linkedin.com/', lastReviewedAt: '', query: '(hiring OR "looking for" OR "job opportunity") (".NET Developer" OR "C# Developer") (trainee OR junior OR jr)' },
    ],
  },
  {
    id: crypto.randomUUID(), label: 'Analista funcional / sistemas', roleFamily: 'functional-analyst', queries: [
      { id: crypto.randomUUID(), label: 'Búsqueda funcional', active: true, searchUrl: 'https://www.linkedin.com/', lastReviewedAt: '', query: '("buscamos" OR "búsqueda" OR "vacante" OR "sumate") ("analista funcional" OR "analista de sistemas" OR "soporte de aplicaciones") (junior OR jr OR trainee)' },
      { id: crypto.randomUUID(), label: 'Functional roles in English', active: true, searchUrl: 'https://www.linkedin.com/', lastReviewedAt: '', query: '(hiring OR "looking for") ("Functional Analyst" OR "Systems Analyst" OR "Application Support") (junior OR trainee)' },
    ],
  },
];

export const createOpportunityWorkspace = (label = 'Radar principal', sourcePresetId = ''): OpportunityWorkspace => {
  const now = new Date().toISOString();
  return {
    version: 1, id: crypto.randomUUID(), label, createdAt: now, updatedAt: now, sourcePresetId,
    opportunities: [], searchProfiles: initialSearchProfiles(), followedSources: [], history: [], lastBackupAt: '',
    settings: { autosaveDelayMs: 650, captureDelimiter: '---', recentDays: 7, connectionMessageLimit: 300, priorityWeights: { ...DEFAULT_PRIORITY_WEIGHTS } },
  };
};

export const addWorkspaceHistory = (workspace: OpportunityWorkspace, action: string, detail: string): OpportunityWorkspace => ({
  ...workspace, updatedAt: new Date().toISOString(), history: [...workspace.history, {
    id: crypto.randomUUID(), createdAt: new Date().toISOString(), action, detail, previousStatus: '' as const, nextStatus: '' as const,
  }].slice(-500),
});

export const updateOpportunityStatus = (opportunity: Opportunity, status: OpportunityStatus, detail = ''): Opportunity => {
  const entry: OpportunityHistoryEntry = {
    id: crypto.randomUUID(), createdAt: new Date().toISOString(), action: 'status-changed', detail: detail || `Estado actualizado a ${status}.`, previousStatus: opportunity.status, nextStatus: status,
  };
  return {
    ...opportunity, status, archivedAt: status === 'archived' ? entry.createdAt : opportunity.archivedAt,
    application: status === 'applied' ? { ...opportunity.application, status: 'applied', appliedAt: entry.createdAt } : opportunity.application,
    history: [...opportunity.history, entry].slice(-200),
  };
};

export const refreshOpportunityPriority = (opportunity: Opportunity): Opportunity => {
  const priorityResult = calculateOpportunityPriority(opportunity, opportunity.application.pack?.matches ?? []);
  const priority: Opportunity['priority'] = opportunity.priority === 'manual' ? 'manual' : priorityResult.level;
  return { ...opportunity, priorityResult, priority };
};

export const profileLabelFromCV = (cv: CVData) => cv.personalInfo.title || cv.personalInfo.name || 'CV actual';
