import { sanitizeCVData } from '../../../utils/cvData';
import type {
  Opportunity, OpportunityApplicationPack, OpportunityCvDraft, OpportunityFollowedSource,
  OpportunityHistoryEntry, OpportunityMessageDraft, OpportunityPreferences, OpportunitySearchProfile,
  OpportunityStatus, OpportunityWorkspace,
} from './types';
import { extractOpportunity, safeExternalUrl } from '../utils/extractor';
import { parsePublishedDate } from '../utils/dates';
import { DEFAULT_PRIORITY_WEIGHTS } from '../utils/priority';

export const OPPORTUNITY_LIMITS = {
  workspaces: 30, opportunities: 500, requirements: 100, technologies: 100, history: 500,
  messages: 20, followedSources: 200, searchProfiles: 30, serializedBytes: 4_000_000,
} as const;

const ownRecord = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.entries(value)) : {};
const text = (value: unknown, max = 10_000) => typeof value === 'string'
  ? Array.from(value).filter((character) => {
      const code = character.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    }).join('').slice(0, max)
  : '';
const id = (value: unknown) => text(value, 120).trim().replace(/[^a-zA-Z0-9._:-]/gu, '-') || crypto.randomUUID();
const iso = (value: unknown, fallback = '') => {
  const candidate = text(value, 40);
  return candidate && Number.isFinite(new Date(candidate).getTime()) ? new Date(candidate).toISOString() : fallback;
};
const bool = (value: unknown, fallback = false) => typeof value === 'boolean' ? value : fallback;
const number = (value: unknown, fallback: number, min: number, max: number) => typeof value === 'number' && Number.isFinite(value)
  ? Math.min(max, Math.max(min, value)) : fallback;
const list = (value: unknown, max: number) => Array.isArray(value) ? value.slice(0, max) : [];
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T) => allowed.includes(value as T) ? value as T : fallback;

const STATUSES: OpportunityStatus[] = ['new', 'needs-review', 'shortlisted', 'discarded', 'preparing', 'ready', 'applied', 'contacted', 'response', 'interview', 'rejected', 'offer', 'archived'];
const SOURCES = ['linkedin-post', 'linkedin-alert', 'recruiter', 'contact', 'hiringroom', 'company-page', 'email', 'job-portal', 'other'] as const;
const SOURCE_KINDS = ['informal-post', 'formal-offer', 'direct-contact', 'repost', 'automated-alert'] as const;
const ROLE_FAMILIES = ['dotnet', 'backend-dotnet', 'csharp', 'fullstack-junior', 'functional-analyst', 'systems-analyst', 'application-support', 'technical-analyst', 'functional-qa', 'other'] as const;

const sanitizeHistory = (value: unknown): OpportunityHistoryEntry[] => list(value, OPPORTUNITY_LIMITS.history).map((item) => {
  const record = ownRecord(item);
  return {
    id: id(record.id), createdAt: iso(record.createdAt, new Date().toISOString()), action: text(record.action, 100), detail: text(record.detail, 1000),
    previousStatus: pick(record.previousStatus, [...STATUSES, ''] as const, ''), nextStatus: pick(record.nextStatus, [...STATUSES, ''] as const, ''),
  };
});

const sanitizeCvDraft = (value: unknown, opportunityId: string): OpportunityCvDraft | null => {
  const record = ownRecord(value);
  if (!record.baseCV || !record.adaptedCV) return null;
  const changes = list(record.changes, 100).map((item) => {
    const change = ownRecord(item);
    return {
      id: id(change.id), field: text(change.field, 100), before: text(change.before, 20_000), after: text(change.after, 20_000),
      reason: text(change.reason, 1000), requirement: text(change.requirement, 1000), evidence: text(change.evidence, 2000),
      status: pick(change.status, ['proposed', 'accepted', 'rejected', 'edited'] as const, 'proposed'),
    };
  });
  return {
    id: id(record.id), opportunityId, sourcePresetId: text(record.sourcePresetId, 120), createdAt: iso(record.createdAt, new Date().toISOString()),
    baseCV: sanitizeCVData(record.baseCV), adaptedCV: sanitizeCVData(record.adaptedCV), changes,
  };
};

const sanitizeMessage = (value: unknown): OpportunityMessageDraft => {
  const record = ownRecord(value);
  return {
    id: id(record.id), kind: pick(record.kind, ['private-message', 'public-comment', 'email', 'connection', 'form', 'interview'] as const, 'private-message'),
    subject: text(record.subject, 500), body: text(record.body, 20_000), updatedAt: iso(record.updatedAt, new Date().toISOString()),
  };
};

const sanitizePack = (value: unknown, opportunityId: string): OpportunityApplicationPack | null => {
  const record = ownRecord(value);
  if (!record.id) return null;
  const contact = ownRecord(record.recruiter);
  const findings = list(record.matches, 200).map((item) => {
    const finding = ownRecord(item);
    return {
      id: id(finding.id), requirementId: id(finding.requirementId), requirement: text(finding.requirement, 1000),
      status: pick(finding.status, ['backed', 'partial', 'introductory', 'not-backed', 'unknown', 'not-applicable'] as const, 'unknown'),
      explanation: text(finding.explanation, 2000), evidence: list(finding.evidence, 20).map((raw) => {
        const evidence = ownRecord(raw);
        return { id: id(evidence.id), source: pick(evidence.source, ['cv', 'project', 'experience', 'education', 'course', 'skill', 'user', 'post'] as const, 'cv'), label: text(evidence.label, 300), excerpt: text(evidence.excerpt, 2000) };
      }),
    };
  });
  return {
    version: 1, id: id(record.id), opportunityId, createdAt: iso(record.createdAt, new Date().toISOString()), updatedAt: iso(record.updatedAt, new Date().toISOString()),
    summary: text(record.summary, 2000), requirements: list(record.requirements, 200).map((item) => text(item, 1000)).filter(Boolean), matches: findings,
    gaps: list(record.gaps, 100).map((item) => text(item, 1000)).filter(Boolean), cvDraft: sanitizeCvDraft(record.cvDraft, opportunityId),
    messages: list(record.messages, OPPORTUNITY_LIMITS.messages).map(sanitizeMessage),
    recruiter: { name: text(contact.name, 160), role: text(contact.role, 160), email: text(contact.email, 320), url: safeExternalUrl(text(contact.url, 2000)), instructions: text(contact.instructions, 2000) },
    applicationUrl: safeExternalUrl(text(record.applicationUrl, 2000)),
    checklist: list(record.checklist, 50).map((item) => { const step = ownRecord(item); return { id: id(step.id), label: text(step.label, 300), status: pick(step.status, ['pending', 'reviewed', 'prepared', 'ready', 'copied', 'sent', 'skipped'] as const, 'pending') }; }),
    notes: text(record.notes, 10_000), pdfFilename: text(record.pdfFilename, 200),
  };
};

export const sanitizeOpportunity = (value: unknown): Opportunity => {
  const record = ownRecord(value);
  const capturedAt = iso(record.capturedAt, new Date().toISOString());
  const originalText = text(record.originalText, 200_000);
  const base = extractOpportunity({
    text: originalText, url: text(record.sourceUrl, 2000), author: text(record.authorName, 160), date: text(ownRecord(record.dateInfo).original || record.publishedAt, 160),
    company: text(record.company, 160), notes: text(record.notes, 10_000), source: pick(record.source, SOURCES, 'other'),
  }, capturedAt);
  const opportunityId = id(record.id);
  const dateRecord = ownRecord(record.dateInfo);
  const dateInfo = parsePublishedDate(text(dateRecord.original || record.publishedAt, 160), capturedAt);
  const requirements = list(record.requirements, OPPORTUNITY_LIMITS.requirements).map((item) => {
    const requirement = ownRecord(item);
    return { id: id(requirement.id), text: text(requirement.text, 1000), kind: pick(requirement.kind, ['required', 'desired', 'unknown'] as const, 'unknown'), confirmed: bool(requirement.confirmed), confidence: pick(requirement.confidence, ['low', 'medium', 'high'] as const, 'low'), evidence: text(requirement.evidence, 2000) };
  }).filter((item) => item.text);
  const technologies = list(record.technologies, OPPORTUNITY_LIMITS.technologies).map((item) => {
    const technology = ownRecord(item);
    return { id: id(technology.id), text: text(technology.text, 300), canonicalName: text(technology.canonicalName, 160), kind: pick(technology.kind, ['required', 'desired', 'unknown'] as const, 'unknown'), confirmed: bool(technology.confirmed), confidence: pick(technology.confidence, ['low', 'medium', 'high'] as const, 'low'), evidence: text(technology.evidence, 2000) };
  }).filter((item) => item.canonicalName);
  const contact = ownRecord(record.contact);
  const application = ownRecord(record.application);
  const extraction = Object.fromEntries(Object.entries(ownRecord(record.extraction)).slice(0, 50).map(([key, raw]) => {
    const extracted = ownRecord(raw);
    return [text(key, 100), {
      value: text(extracted.value, 2000), confidence: pick(extracted.confidence, ['low', 'medium', 'high'] as const, 'low'),
      evidence: text(extracted.evidence, 2000), confirmed: bool(extracted.confirmed),
    }];
  }).filter(([key]) => key));
  const priorityRecord = ownRecord(record.priorityResult);
  const priorityFactors = list(priorityRecord.factors, 50).map((item) => {
    const factor = ownRecord(item);
    return { id: id(factor.id), label: text(factor.label, 300), weight: number(factor.weight, 0, -100, 100), applied: bool(factor.applied), reason: text(factor.reason, 1000) };
  });
  return {
    ...base, id: opportunityId, title: text(record.title, 160) || base.title, company: text(record.company, 160) || base.company,
    source: pick(record.source, SOURCES, base.source), sourceKind: pick(record.sourceKind, SOURCE_KINDS, base.sourceKind), sourceUrl: safeExternalUrl(text(record.sourceUrl, 2000)),
    authorName: text(record.authorName, 160), authorRole: text(record.authorRole, 160), authorUrl: safeExternalUrl(text(record.authorUrl, 2000)),
    publishedAt: dateInfo.inferredAt, dateConfidence: dateInfo.confidence, dateInfo, location: text(record.location, 300),
    workMode: pick(record.workMode, ['onsite', 'hybrid', 'remote', 'unknown'] as const, 'unknown'), employmentType: text(record.employmentType, 160), seniority: text(record.seniority, 100),
    roleFamily: pick(record.roleFamily, ROLE_FAMILIES, base.roleFamily), description: text(record.description, 5000) || base.description,
    requirements: requirements.length ? requirements : base.requirements,
    technologies: technologies.length ? technologies : base.technologies,
    responsibilities: list(record.responsibilities, 100).map((item) => text(item, 1000)).filter(Boolean), benefits: list(record.benefits, 100).map((item) => text(item, 1000)).filter(Boolean),
    contact: { name: text(contact.name, 160), role: text(contact.role, 160), email: text(contact.email, 320), url: safeExternalUrl(text(contact.url, 2000)), instructions: text(contact.instructions, 2000) },
    applicationUrl: safeExternalUrl(text(record.applicationUrl, 2000)), applicationMethod: text(record.applicationMethod, 160), status: pick(record.status, STATUSES, 'needs-review'),
    priority: pick(record.priority, ['high', 'medium', 'low', 'manual'] as const, 'medium'),
    priorityResult: { level: pick(priorityRecord.level, ['high', 'medium', 'low'] as const, base.priorityResult.level), score: number(priorityRecord.score, 0, -1000, 1000), factors: priorityFactors },
    tags: list(record.tags, 50).map((item) => text(item, 100)).filter(Boolean),
    notes: text(record.notes, 10_000), history: sanitizeHistory(record.history).slice(-200), duplicateOf: text(record.duplicateOf, 120), archivedAt: iso(record.archivedAt),
    extraction: Object.keys(extraction).length ? extraction : base.extraction,
    application: { status: pick(application.status, ['not-started', 'preparing', 'ready', 'applied'] as const, 'not-started'), appliedAt: iso(application.appliedAt), pack: sanitizePack(application.pack, opportunityId) },
  };
};

const sanitizeSearchProfile = (value: unknown): OpportunitySearchProfile => {
  const record = ownRecord(value);
  return {
    id: id(record.id), label: text(record.label, 160), roleFamily: pick(record.roleFamily, ROLE_FAMILIES, 'other'),
    queries: list(record.queries, 30).map((item) => { const query = ownRecord(item); return { id: id(query.id), label: text(query.label, 160), query: text(query.query, 5000), active: bool(query.active, true), searchUrl: safeExternalUrl(text(query.searchUrl, 2000)) || 'https://www.linkedin.com/', lastReviewedAt: iso(query.lastReviewedAt) }; }),
  };
};

const sanitizeFollowedSource = (value: unknown): OpportunityFollowedSource => {
  const record = ownRecord(value);
  return { id: id(record.id), type: pick(record.type, ['recruiter', 'company'] as const, 'company'), name: text(record.name, 160), organization: text(record.organization, 160), url: safeExternalUrl(text(record.url, 2000)), specialty: text(record.specialty, 500), lastReviewedAt: iso(record.lastReviewedAt), notes: text(record.notes, 4000), active: bool(record.active, true) };
};

export const sanitizeOpportunityWorkspace = (value: unknown): OpportunityWorkspace => {
  const record = ownRecord(value);
  const now = new Date().toISOString();
  const settings = ownRecord(record.settings);
  const rawWeights = ownRecord(settings.priorityWeights);
  const priorityWeights = Object.fromEntries(Object.keys(DEFAULT_PRIORITY_WEIGHTS).map((key) => [key, number(rawWeights[key], DEFAULT_PRIORITY_WEIGHTS[key], -20, 20)]));
  const opportunities = list(record.opportunities, OPPORTUNITY_LIMITS.opportunities).map(sanitizeOpportunity);
  const unique = new Map<string, Opportunity>();
  for (const opportunity of opportunities) if (!unique.has(opportunity.id)) unique.set(opportunity.id, opportunity);
  return {
    version: 1, id: id(record.id), label: text(record.label, 160) || 'Radar local', createdAt: iso(record.createdAt, now), updatedAt: iso(record.updatedAt, now), sourcePresetId: text(record.sourcePresetId, 120),
    opportunities: [...unique.values()], searchProfiles: list(record.searchProfiles, OPPORTUNITY_LIMITS.searchProfiles).map(sanitizeSearchProfile),
    followedSources: list(record.followedSources, OPPORTUNITY_LIMITS.followedSources).map(sanitizeFollowedSource), history: sanitizeHistory(record.history), lastBackupAt: iso(record.lastBackupAt),
    settings: { autosaveDelayMs: number(settings.autosaveDelayMs, 650, 250, 5000), captureDelimiter: text(settings.captureDelimiter, 40) || '---', recentDays: number(settings.recentDays, 7, 1, 30), connectionMessageLimit: number(settings.connectionMessageLimit, 300, 50, 1000), priorityWeights },
  };
};

export const parseOpportunityWorkspace = (value: unknown): OpportunityWorkspace => {
  let source = value;
  if (typeof value === 'string') {
    if (new TextEncoder().encode(value).byteLength > OPPORTUNITY_LIMITS.serializedBytes) throw new Error('El archivo supera el límite permitido.');
    source = JSON.parse(value) as unknown;
  }
  const record = ownRecord(source);
  const version = typeof record.version === 'number' ? record.version : 0;
  if (version > 1) throw new Error('La versión del workspace es más nueva que esta aplicación.');
  if (!record.id || !record.label || !Array.isArray(record.opportunities)) throw new Error('El archivo no es un workspace de Oportunidades válido.');
  return sanitizeOpportunityWorkspace({ ...record, version: 1 });
};

export const parseOpportunityWorkspaceList = (value: unknown): OpportunityWorkspace[] => {
  let source = value;
  if (typeof value === 'string') source = JSON.parse(value) as unknown;
  const record = ownRecord(source);
  const items = Array.isArray(source) ? source : Array.isArray(record.workspaces) ? record.workspaces : [source];
  return items.slice(0, OPPORTUNITY_LIMITS.workspaces).map(parseOpportunityWorkspace);
};

export type OpportunityJsonKind = 'workspace' | 'backup' | 'cv-preset' | 'linkedin-workspace' | 'unknown' | 'invalid-json';

export const detectOpportunityJsonKind = (value: unknown): OpportunityJsonKind => {
  let source = value;
  if (typeof value === 'string') {
    if (new TextEncoder().encode(value).byteLength > OPPORTUNITY_LIMITS.serializedBytes) return 'invalid-json';
    try { source = JSON.parse(value) as unknown; } catch { return 'invalid-json'; }
  }
  const record = ownRecord(source);
  if (Array.isArray(record.workspaces)
    && record.workspaces.every((item) => Array.isArray(ownRecord(item).opportunities))) return 'backup';
  if (Array.isArray(record.opportunities) && record.id && record.label) return 'workspace';
  const presetData = ownRecord(record.data);
  if (record.id && record.label && ownRecord(presetData.personalInfo).name !== undefined
    && Array.isArray(presetData.skills)) return 'cv-preset';
  if (record.id && record.label && record.current && record.draft
    && !Array.isArray(record.opportunities)) return 'linkedin-workspace';
  return 'unknown';
};

export const sanitizeOpportunityPreferences = (value: unknown): OpportunityPreferences => {
  const record = ownRecord(value);
  return { version: 1, lastView: pick(record.lastView, ['dashboard', 'search', 'inbox', 'prepare', 'sources'] as const, 'dashboard'), lastOpportunityId: text(record.lastOpportunityId, 120), statusFilter: text(record.statusFilter, 80), search: text(record.search, 300) };
};
