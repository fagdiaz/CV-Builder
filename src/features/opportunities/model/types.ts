import type { CVData } from '../../../types/resume';

export const OPPORTUNITY_WORKSPACE_VERSION = 1 as const;

export type OpportunityStatus =
  | 'new' | 'needs-review' | 'shortlisted' | 'discarded' | 'preparing' | 'ready'
  | 'applied' | 'contacted' | 'response' | 'interview' | 'rejected' | 'offer' | 'archived';
export type OpportunityPriority = 'high' | 'medium' | 'low' | 'manual';
export type OpportunityConfidence = 'low' | 'medium' | 'high';
export type OpportunityRecency = 'recent' | 'old' | 'unknown';
export type OpportunityRoleFamily =
  | 'dotnet' | 'backend-dotnet' | 'csharp' | 'fullstack-junior' | 'functional-analyst'
  | 'systems-analyst' | 'application-support' | 'technical-analyst' | 'functional-qa' | 'other';
export type OpportunitySource =
  | 'linkedin-post' | 'linkedin-alert' | 'recruiter' | 'contact' | 'hiringroom'
  | 'company-page' | 'email' | 'job-portal' | 'other';
export type OpportunitySourceKind = 'informal-post' | 'formal-offer' | 'direct-contact' | 'repost' | 'automated-alert';
export type OpportunityMatchStatus = 'backed' | 'partial' | 'introductory' | 'not-backed' | 'unknown' | 'not-applicable';
export type OpportunityStepStatus = 'pending' | 'reviewed' | 'prepared' | 'ready' | 'copied' | 'sent' | 'skipped';

export interface OpportunityEvidence {
  id: string;
  source: 'cv' | 'project' | 'experience' | 'education' | 'course' | 'skill' | 'user' | 'post';
  label: string;
  excerpt: string;
}

export interface ExtractedField<T> {
  value: T;
  confidence: OpportunityConfidence;
  evidence: string;
  confirmed: boolean;
}

export interface OpportunityRequirement {
  id: string;
  text: string;
  kind: 'required' | 'desired' | 'unknown';
  confirmed: boolean;
  confidence: OpportunityConfidence;
  evidence: string;
}

export interface OpportunityTechnology extends OpportunityRequirement {
  canonicalName: string;
}

export interface OpportunityContact {
  name: string;
  role: string;
  email: string;
  url: string;
  instructions: string;
}

export interface OpportunityAuthor {
  name: string;
  role: string;
  url: string;
}

export interface OpportunityHistoryEntry {
  id: string;
  createdAt: string;
  action: string;
  detail: string;
  previousStatus: OpportunityStatus | '';
  nextStatus: OpportunityStatus | '';
}

export interface OpportunityPriorityFactor {
  id: string;
  label: string;
  weight: number;
  applied: boolean;
  reason: string;
}

export interface OpportunityPriorityResult {
  level: Exclude<OpportunityPriority, 'manual'>;
  score: number;
  factors: OpportunityPriorityFactor[];
}

export interface OpportunityMatchFinding {
  id: string;
  requirementId: string;
  requirement: string;
  status: OpportunityMatchStatus;
  explanation: string;
  evidence: OpportunityEvidence[];
}

export interface OpportunityCvChange {
  id: string;
  field: string;
  before: string;
  after: string;
  reason: string;
  requirement: string;
  evidence: string;
  status: 'proposed' | 'accepted' | 'rejected' | 'edited';
}

export interface OpportunityCvDraft {
  id: string;
  opportunityId: string;
  sourcePresetId: string;
  createdAt: string;
  baseCV: CVData;
  adaptedCV: CVData;
  changes: OpportunityCvChange[];
}

export interface OpportunityMessageDraft {
  id: string;
  kind: 'private-message' | 'public-comment' | 'email' | 'connection' | 'form' | 'interview';
  subject: string;
  body: string;
  updatedAt: string;
}

export interface OpportunityApplicationStep {
  id: string;
  label: string;
  status: OpportunityStepStatus;
}

export interface OpportunityApplicationPack {
  version: 1;
  id: string;
  opportunityId: string;
  createdAt: string;
  updatedAt: string;
  summary: string;
  requirements: string[];
  matches: OpportunityMatchFinding[];
  gaps: string[];
  cvDraft: OpportunityCvDraft | null;
  messages: OpportunityMessageDraft[];
  recruiter: OpportunityContact;
  applicationUrl: string;
  checklist: OpportunityApplicationStep[];
  notes: string;
  pdfFilename: string;
}

export interface OpportunityApplication {
  status: 'not-started' | 'preparing' | 'ready' | 'applied';
  appliedAt: string;
  pack: OpportunityApplicationPack | null;
}

export interface OpportunityDateInfo {
  original: string;
  inferredAt: string;
  confidence: OpportunityConfidence;
  recency: OpportunityRecency;
}

export interface Opportunity {
  id: string;
  version: 1;
  title: string;
  company: string;
  source: OpportunitySource;
  sourceKind: OpportunitySourceKind;
  sourceUrl: string;
  originalText: string;
  normalizedText: string;
  authorName: string;
  authorRole: string;
  authorUrl: string;
  publishedAt: string;
  capturedAt: string;
  dateConfidence: OpportunityConfidence;
  dateInfo: OpportunityDateInfo;
  location: string;
  workMode: 'onsite' | 'hybrid' | 'remote' | 'unknown';
  employmentType: string;
  seniority: string;
  roleFamily: OpportunityRoleFamily;
  description: string;
  requirements: OpportunityRequirement[];
  technologies: OpportunityTechnology[];
  responsibilities: string[];
  benefits: string[];
  contact: OpportunityContact;
  applicationUrl: string;
  applicationMethod: string;
  status: OpportunityStatus;
  priority: OpportunityPriority;
  priorityResult: OpportunityPriorityResult;
  tags: string[];
  notes: string;
  history: OpportunityHistoryEntry[];
  duplicateOf: string;
  archivedAt: string;
  extraction: Record<string, ExtractedField<string>>;
  application: OpportunityApplication;
}

export interface OpportunitySearchQuery {
  id: string;
  label: string;
  query: string;
  active: boolean;
  searchUrl: string;
  lastReviewedAt: string;
}

export interface OpportunitySearchProfile {
  id: string;
  label: string;
  roleFamily: OpportunityRoleFamily;
  queries: OpportunitySearchQuery[];
}

export interface OpportunityFollowedSource {
  id: string;
  type: 'recruiter' | 'company';
  name: string;
  organization: string;
  url: string;
  specialty: string;
  lastReviewedAt: string;
  notes: string;
  active: boolean;
}

export interface OpportunityWorkspaceSettings {
  autosaveDelayMs: number;
  captureDelimiter: string;
  recentDays: number;
  connectionMessageLimit: number;
  priorityWeights: Record<string, number>;
}

export interface OpportunityWorkspace {
  version: typeof OPPORTUNITY_WORKSPACE_VERSION;
  id: string;
  label: string;
  createdAt: string;
  updatedAt: string;
  sourcePresetId: string;
  opportunities: Opportunity[];
  searchProfiles: OpportunitySearchProfile[];
  followedSources: OpportunityFollowedSource[];
  history: OpportunityHistoryEntry[];
  settings: OpportunityWorkspaceSettings;
  lastBackupAt: string;
}

export interface OpportunityImportBatch {
  id: string;
  filename: string;
  capturedAt: string;
  items: Array<Pick<Opportunity, 'originalText' | 'sourceUrl' | 'authorName' | 'publishedAt' | 'company' | 'notes'>>;
  warnings: string[];
}

export interface OpportunityPreferences {
  version: 1;
  lastView: 'dashboard' | 'search' | 'inbox' | 'prepare' | 'sources';
  lastOpportunityId: string;
  statusFilter: string;
  search: string;
}
