export const LINKEDIN_WORKSPACE_VERSION = 2 as const;

export type LinkedInSection =
  | 'headline'
  | 'about'
  | 'experience'
  | 'education'
  | 'projects'
  | 'skills'
  | 'featured'
  | 'posts'
  | 'alignment';

export type LinkedInStepStatus = 'pending' | 'ready' | 'copied' | 'applied' | 'skipped';
export type LinkedInSnapshotVerificationStatus = 'empty' | 'provisional' | 'verified';
export type LinkedInProfileSection = Exclude<LinkedInSection, 'alignment'>;
export type LinkedInChangeType = 'added' | 'removed' | 'modified' | 'reordered' | 'contradiction' | 'unsupported';
export type LinkedInSeverity = 'info' | 'warning' | 'error';
export type LinkedInEvidenceType = 'cv' | 'project' | 'documentation' | 'file' | 'user' | 'experience' | 'education';
export type LinkedInConfidence = 'low' | 'medium' | 'high';

export interface LinkedInHeadline {
  text: string;
  originalProposal: string;
  variants: string[];
}

export interface LinkedInAbout {
  text: string;
  shortText: string;
  originalProposal: string;
}

export interface LinkedInExperience {
  id: string;
  title: string;
  company: string;
  employmentType: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
  proposedDescription: string;
  skillIds: string[];
  evidenceIds: string[];
  intentionalDifference: boolean;
}

export type LinkedInEducationStatus =
  | 'not-specified'
  | 'in-progress'
  | 'coursework-complete'
  | 'final-pending'
  | 'defense-pending'
  | 'graduated'
  | 'future';

export interface LinkedInEducation {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate: string;
  status: LinkedInEducationStatus;
  description: string;
  capstoneProject: string;
  activities: string;
  skillIds: string[];
  evidenceIds: string[];
  intentionalDifference: boolean;
}

export type LinkedInProjectKind = 'unspecified' | 'individual' | 'collaborative' | 'academic' | 'personal' | 'work';

export interface LinkedInProject {
  id: string;
  name: string;
  status: string;
  role: string;
  context: string;
  shortDescription: string;
  description: string;
  technologies: string[];
  responsibilities: string[];
  results: string[];
  url: string;
  date: string;
  evidenceIds: string[];
  skillIds: string[];
  featuredRecommended: boolean;
  order: number;
  kind: LinkedInProjectKind;
  intentionalDifference: boolean;
}

export type LinkedInSkillCategory =
  | 'primary'
  | 'backend'
  | 'data'
  | 'frontend'
  | 'tools'
  | 'infrastructure'
  | 'corporate'
  | 'introductory'
  | 'hidden';

export interface LinkedInSkill {
  id: string;
  name: string;
  category: LinkedInSkillCategory;
  priority: number;
  declaredLevel: string;
  evidenceIds: string[];
  origin: string;
  visible: boolean;
  projectIds: string[];
  experienceIds: string[];
  educationIds: string[];
  updateStatus: LinkedInStepStatus;
}

export type LinkedInFeaturedType = 'project' | 'repository' | 'cv' | 'portfolio' | 'post' | 'documentation' | 'demo';

export interface LinkedInFeaturedItem {
  id: string;
  title: string;
  description: string;
  url: string;
  type: LinkedInFeaturedType;
  order: number;
  evidenceIds: string[];
  status: LinkedInStepStatus;
}

export type LinkedInPostType =
  | 'project-presentation'
  | 'progress-update'
  | 'technical-close'
  | 'learning'
  | 'job-search'
  | 'new-repository'
  | 'academic-completion'
  | 'cv-builder-launch';

export type LinkedInPostStatus = 'draft' | 'planned' | 'archived';

export interface LinkedInPostDraft {
  id: string;
  type: LinkedInPostType;
  internalTitle: string;
  body: string;
  objective: string;
  audience: string;
  relatedProjectId: string;
  status: LinkedInPostStatus;
  plannedAt: string;
}

export interface LinkedInProfileSnapshot {
  name: string;
  location: string;
  profileUrl: string;
  headline: LinkedInHeadline;
  about: LinkedInAbout;
  experience: LinkedInExperience[];
  education: LinkedInEducation[];
  projects: LinkedInProject[];
  skills: LinkedInSkill[];
  featured: LinkedInFeaturedItem[];
  posts: LinkedInPostDraft[];
  languages: string[];
}

export type LinkedInProfileDraft = LinkedInProfileSnapshot;

export interface LinkedInUpdateStep {
  id: string;
  section: LinkedInSection;
  entityId?: string;
  label: string;
  status: LinkedInStepStatus;
  lastCopiedAt: string;
  appliedAt: string;
  skippedAt: string;
  notes: string;
}

export interface LinkedInChangeHistory {
  id: string;
  createdAt: string;
  section: LinkedInSection;
  entityId: string;
  previousText: string;
  nextText: string;
  reason: string;
  source: string;
  status: LinkedInStepStatus;
  workspaceId: string;
}

export interface LinkedInEvidence {
  id: string;
  type: LinkedInEvidenceType;
  label: string;
  description: string;
  source: string;
  reviewedAt: string;
  confidence: LinkedInConfidence;
  notes: string;
}

export interface LinkedInAlignmentFinding {
  id: string;
  severity: LinkedInSeverity;
  section: LinkedInSection;
  description: string;
  cvValue: string;
  linkedInValue: string;
  recommendation: string;
  status: 'open' | 'dismissed' | 'resolved';
}

export interface LinkedInDismissedFinding {
  id: string;
  reason: string;
  dismissedAt: string;
}

export interface LinkedInWorkspaceSettings {
  historyLimit: number;
  headlineSoftLimit: number;
  aboutSoftLimit: number;
  primarySkillCount: number;
  autosaveDelayMs: number;
}

export type LinkedInSnapshotVerification = Record<LinkedInProfileSection, LinkedInSnapshotVerificationStatus>;

export interface LinkedInWorkspace {
  version: typeof LINKEDIN_WORKSPACE_VERSION;
  id: string;
  label: string;
  createdAt: string;
  updatedAt: string;
  targetRole: string;
  profileUrl: string;
  sourcePresetId: string;
  snapshotVerification: LinkedInSnapshotVerification;
  lastBackupAt: string;
  current: LinkedInProfileSnapshot;
  draft: LinkedInProfileDraft;
  steps: LinkedInUpdateStep[];
  history: LinkedInChangeHistory[];
  settings: LinkedInWorkspaceSettings;
  evidence: LinkedInEvidence[];
  dismissedFindings: LinkedInDismissedFinding[];
}

export interface LinkedInProfileChange {
  id: string;
  type: LinkedInChangeType;
  section: LinkedInSection;
  entityId: string;
  field: string;
  label: string;
  previousValue: string;
  nextValue: string;
  intentional: boolean;
}

export interface LinkedInPreferences {
  version: 1;
  lastSection: LinkedInSection;
  compactNavigation: boolean;
  lastView: 'profile' | 'diff' | 'alignment' | 'wizard' | 'evidence' | 'history';
  lastStepId: string;
  stepFilter: 'all' | LinkedInStepStatus;
}
