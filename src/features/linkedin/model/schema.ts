import {
  LINKEDIN_WORKSPACE_VERSION,
  type LinkedInAbout,
  type LinkedInChangeHistory,
  type LinkedInDismissedFinding,
  type LinkedInEducation,
  type LinkedInEducationStatus,
  type LinkedInEvidence,
  type LinkedInEvidenceType,
  type LinkedInFeaturedItem,
  type LinkedInFeaturedType,
  type LinkedInHeadline,
  type LinkedInPostDraft,
  type LinkedInPostStatus,
  type LinkedInPostType,
  type LinkedInPreferences,
  type LinkedInProfileSection,
  type LinkedInProfileSnapshot,
  type LinkedInProject,
  type LinkedInProjectKind,
  type LinkedInSection,
  type LinkedInSkill,
  type LinkedInSkillCategory,
  type LinkedInStepStatus,
  type LinkedInSnapshotVerification,
  type LinkedInSnapshotVerificationStatus,
  type LinkedInUpdateStep,
  type LinkedInWorkspace,
  type LinkedInWorkspaceSettings,
  type LinkedInExperience,
} from './types';

type UnknownRecord = Record<string, unknown>;

export const LINKEDIN_STORAGE_LIMITS = {
  serializedBytes: 2 * 1024 * 1024,
  workspaces: 30,
  experience: 40,
  education: 30,
  projects: 50,
  skills: 200,
  featured: 50,
  posts: 100,
  evidence: 250,
  steps: 500,
  history: 500,
  dismissedFindings: 300,
} as const;

export const DEFAULT_LINKEDIN_SETTINGS: LinkedInWorkspaceSettings = {
  historyLimit: 200,
  headlineSoftLimit: 220,
  aboutSoftLimit: 2_600,
  primarySkillCount: 5,
  autosaveDelayMs: 600,
};

const sectionValues: LinkedInSection[] = [
  'headline', 'about', 'experience', 'education', 'projects', 'skills', 'featured', 'posts', 'alignment',
];
const stepStatusValues: LinkedInStepStatus[] = ['pending', 'ready', 'copied', 'applied', 'skipped'];
const educationStatusValues: LinkedInEducationStatus[] = [
  'not-specified', 'in-progress', 'coursework-complete', 'final-pending', 'defense-pending', 'graduated', 'future',
];
const projectKindValues: LinkedInProjectKind[] = [
  'unspecified', 'individual', 'collaborative', 'academic', 'personal', 'work',
];
const skillCategoryValues: LinkedInSkillCategory[] = [
  'primary', 'backend', 'data', 'frontend', 'tools', 'infrastructure', 'corporate', 'introductory', 'hidden',
];
const featuredTypeValues: LinkedInFeaturedType[] = [
  'project', 'repository', 'cv', 'portfolio', 'post', 'documentation', 'demo',
];
const postTypeValues: LinkedInPostType[] = [
  'project-presentation', 'progress-update', 'technical-close', 'learning', 'job-search', 'new-repository',
  'academic-completion', 'cv-builder-launch',
];
const postStatusValues: LinkedInPostStatus[] = ['draft', 'planned', 'archived'];
const evidenceTypeValues: LinkedInEvidenceType[] = [
  'cv', 'project', 'documentation', 'file', 'user', 'experience', 'education',
];
const snapshotVerificationValues: LinkedInSnapshotVerificationStatus[] = ['empty', 'provisional', 'verified'];
export const LINKEDIN_PROFILE_SECTIONS: LinkedInProfileSection[] = [
  'headline', 'about', 'experience', 'education', 'projects', 'skills', 'featured', 'posts',
];

const isSafeRecord = (value: unknown): value is UnknownRecord => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const asRecord = (value: unknown): UnknownRecord => (isSafeRecord(value) ? value : {});
const own = (source: UnknownRecord, key: string) => (
  Object.prototype.hasOwnProperty.call(source, key) ? source[key] : undefined
);

const safeText = (value: unknown, maxLength: number) => (
  typeof value === 'string'
    ? Array.from(value)
      .filter((character) => {
        const code = character.charCodeAt(0);
        return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
      })
      .join('')
      .slice(0, maxLength)
      .trim()
    : ''
);

const safeBoolean = (value: unknown) => value === true;
const safeNumber = (value: unknown, fallback: number, min: number, max: number) => (
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback
);

const safeEnum = <T extends string>(value: unknown, values: readonly T[], fallback: T): T => (
  typeof value === 'string' && values.includes(value as T) ? value as T : fallback
);

const safeTextList = (value: unknown, maxItems = 100, maxLength = 200) => (
  Array.isArray(value)
    ? value.map((item) => safeText(item, maxLength)).filter(Boolean).slice(0, maxItems)
    : []
);

const hasUrlControlCharacters = (value: string) => Array.from(value).some((character) => {
  const code = character.charCodeAt(0);
  return code <= 31 || (code >= 127 && code <= 159);
});
const isLocalDevelopmentHost = (hostname: string) => (
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
);

export const normalizeLinkedInId = (value: unknown, fallback: string) => {
  const normalized = safeText(value, 100)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return normalized || fallback;
};

export const createLinkedInId = (prefix: string) => {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return normalizeLinkedInId(`${prefix}-${random}`, `${prefix}-${Date.now()}`);
};

export const safeHttpUrl = (value: unknown) => {
  if (typeof value !== 'string' || hasUrlControlCharacters(value)) return '';
  const text = value.trim().slice(0, 500);
  if (!text) return '';
  try {
    const url = new URL(text);
    if (url.username || url.password || !url.hostname) return '';
    if (url.protocol === 'https:') return url.href;
    return url.protocol === 'http:' && isLocalDevelopmentHost(url.hostname.toLowerCase()) ? url.href : '';
  } catch {
    return '';
  }
};

export const safeLinkedInProfileUrl = (value: unknown) => {
  const url = safeHttpUrl(value);
  if (!url) return '';
  const parsed = new URL(url);
  const hostname = parsed.hostname.toLowerCase();
  return parsed.protocol === 'https:' && !parsed.port
    && (hostname === 'linkedin.com' || hostname === 'www.linkedin.com' || hostname.endsWith('.linkedin.com'))
    ? parsed.href
    : '';
};

export const linkedInProfileUrlWarning = (value: unknown) => {
  const url = safeLinkedInProfileUrl(value);
  if (!url) return '';
  return new URL(url).pathname.startsWith('/in/')
    ? ''
    : 'La URL es válida, pero no parece corresponder a un perfil personal (/in/). Verificala manualmente.';
};

const safeTimestamp = (value: unknown, fallback = '') => {
  const text = safeText(value, 40);
  if (!text || Number.isNaN(Date.parse(text))) return fallback;
  return new Date(text).toISOString();
};

const safeIdList = (value: unknown) => Array.from(new Set(
  safeTextList(value, 100, 100).map((id, index) => normalizeLinkedInId(id, `item-${index + 1}`)),
));

const uniqueIds = <T>(items: T[], prefix: string, getId: (item: T) => string, setId: (item: T, id: string) => T) => {
  const used = new Set<string>();
  return items.map((item, index) => {
    const base = normalizeLinkedInId(getId(item), `${prefix}-${index + 1}`);
    let id = base;
    let suffix = 2;
    while (used.has(id)) id = `${base}-${suffix++}`;
    used.add(id);
    return setId(item, id);
  });
};

const sanitizeHeadline = (value: unknown): LinkedInHeadline => {
  const source = asRecord(value);
  const text = safeText(own(source, 'text'), 600);
  return {
    text,
    originalProposal: safeText(own(source, 'originalProposal'), 600) || text,
    variants: safeTextList(own(source, 'variants'), 10, 600),
  };
};

const sanitizeAbout = (value: unknown): LinkedInAbout => {
  const source = asRecord(value);
  const text = safeText(own(source, 'text'), 12_000);
  return {
    text,
    shortText: safeText(own(source, 'shortText'), 3_000),
    originalProposal: safeText(own(source, 'originalProposal'), 12_000) || text,
  };
};

const sanitizeExperience = (value: unknown): LinkedInExperience[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.experience).map((raw, index) => {
    const source = asRecord(raw);
    const description = safeText(own(source, 'description'), 8_000);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `experience-${index + 1}`),
      title: safeText(own(source, 'title'), 200),
      company: safeText(own(source, 'company'), 200),
      employmentType: safeText(own(source, 'employmentType'), 100),
      location: safeText(own(source, 'location'), 200),
      startDate: safeText(own(source, 'startDate'), 50),
      endDate: safeText(own(source, 'endDate'), 50),
      current: safeBoolean(own(source, 'current')),
      description,
      proposedDescription: safeText(own(source, 'proposedDescription'), 8_000) || description,
      skillIds: safeIdList(own(source, 'skillIds')),
      evidenceIds: safeIdList(own(source, 'evidenceIds')),
      intentionalDifference: safeBoolean(own(source, 'intentionalDifference')),
    };
  });
  return uniqueIds(items, 'experience', (item) => item.id, (item, id) => ({ ...item, id }));
};

const sanitizeEducation = (value: unknown): LinkedInEducation[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.education).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `education-${index + 1}`),
      institution: safeText(own(source, 'institution'), 200),
      degree: safeText(own(source, 'degree'), 250),
      fieldOfStudy: safeText(own(source, 'fieldOfStudy'), 200),
      startDate: safeText(own(source, 'startDate'), 50),
      endDate: safeText(own(source, 'endDate'), 50),
      status: safeEnum(own(source, 'status'), educationStatusValues, 'not-specified'),
      description: safeText(own(source, 'description'), 8_000),
      capstoneProject: safeText(own(source, 'capstoneProject'), 2_000),
      activities: safeText(own(source, 'activities'), 3_000),
      skillIds: safeIdList(own(source, 'skillIds')),
      evidenceIds: safeIdList(own(source, 'evidenceIds')),
      intentionalDifference: safeBoolean(own(source, 'intentionalDifference')),
    };
  });
  return uniqueIds(items, 'education', (item) => item.id, (item, id) => ({ ...item, id }));
};

const sanitizeProjects = (value: unknown): LinkedInProject[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.projects).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `project-${index + 1}`),
      name: safeText(own(source, 'name'), 250),
      status: safeText(own(source, 'status'), 100),
      role: safeText(own(source, 'role'), 250),
      context: safeText(own(source, 'context'), 500),
      shortDescription: safeText(own(source, 'shortDescription'), 1_000),
      description: safeText(own(source, 'description'), 10_000),
      technologies: safeTextList(own(source, 'technologies'), 80, 150),
      responsibilities: safeTextList(own(source, 'responsibilities'), 100, 1_000),
      results: safeTextList(own(source, 'results'), 50, 1_000),
      url: safeHttpUrl(own(source, 'url')),
      date: safeText(own(source, 'date'), 80),
      evidenceIds: safeIdList(own(source, 'evidenceIds')),
      skillIds: safeIdList(own(source, 'skillIds')),
      featuredRecommended: safeBoolean(own(source, 'featuredRecommended')),
      order: safeNumber(own(source, 'order'), index, 0, 1_000),
      kind: safeEnum(own(source, 'kind'), projectKindValues, 'unspecified'),
      intentionalDifference: safeBoolean(own(source, 'intentionalDifference')),
    };
  });
  return uniqueIds(items, 'project', (item) => item.id, (item, id) => ({ ...item, id }));
};

const sanitizeSkills = (value: unknown): LinkedInSkill[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.skills).map((raw, index) => {
    const source = asRecord(raw);
    const category = safeEnum(own(source, 'category'), skillCategoryValues, 'primary');
    return {
      id: normalizeLinkedInId(own(source, 'id'), `skill-${index + 1}`),
      name: safeText(own(source, 'name'), 150),
      category,
      priority: safeNumber(own(source, 'priority'), index + 1, 0, 1_000),
      declaredLevel: safeText(own(source, 'declaredLevel'), 100),
      evidenceIds: safeIdList(own(source, 'evidenceIds')),
      origin: safeText(own(source, 'origin'), 150),
      visible: own(source, 'visible') === undefined ? category !== 'hidden' : safeBoolean(own(source, 'visible')),
      projectIds: safeIdList(own(source, 'projectIds')),
      experienceIds: safeIdList(own(source, 'experienceIds')),
      educationIds: safeIdList(own(source, 'educationIds')),
      updateStatus: safeEnum(own(source, 'updateStatus'), stepStatusValues, 'pending'),
    };
  }).filter((item) => item.name);
  return uniqueIds(items, 'skill', (item) => item.id, (item, id) => ({ ...item, id }));
};

const sanitizeFeatured = (value: unknown): LinkedInFeaturedItem[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.featured).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `featured-${index + 1}`),
      title: safeText(own(source, 'title'), 250),
      description: safeText(own(source, 'description'), 2_000),
      url: safeHttpUrl(own(source, 'url')),
      type: safeEnum(own(source, 'type'), featuredTypeValues, 'project'),
      order: safeNumber(own(source, 'order'), index, 0, 1_000),
      evidenceIds: safeIdList(own(source, 'evidenceIds')),
      status: safeEnum(own(source, 'status'), stepStatusValues, 'pending'),
    };
  }).filter((item) => item.title || item.url);
  return uniqueIds(items, 'featured', (item) => item.id, (item, id) => ({ ...item, id }));
};

const sanitizePosts = (value: unknown): LinkedInPostDraft[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.posts).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `post-${index + 1}`),
      type: safeEnum(own(source, 'type'), postTypeValues, 'learning'),
      internalTitle: safeText(own(source, 'internalTitle'), 250),
      body: safeText(own(source, 'body'), 12_000),
      objective: safeText(own(source, 'objective'), 500),
      audience: safeText(own(source, 'audience'), 500),
      relatedProjectId: normalizeLinkedInId(own(source, 'relatedProjectId'), ''),
      status: safeEnum(own(source, 'status'), postStatusValues, 'draft'),
      plannedAt: /^\d{4}-\d{2}-\d{2}$/u.test(safeText(own(source, 'plannedAt'), 40))
        && !Number.isNaN(Date.parse(`${safeText(own(source, 'plannedAt'), 40)}T00:00:00Z`))
        ? safeText(own(source, 'plannedAt'), 40)
        : '',
    };
  });
  return uniqueIds(items, 'post', (item) => item.id, (item, id) => ({ ...item, id }));
};

export const createEmptyLinkedInProfile = (): LinkedInProfileSnapshot => ({
  name: '',
  location: '',
  profileUrl: '',
  headline: { text: '', originalProposal: '', variants: [] },
  about: { text: '', shortText: '', originalProposal: '' },
  experience: [],
  education: [],
  projects: [],
  skills: [],
  featured: [],
  posts: [],
  languages: [],
});

export const profileSectionHasContent = (profile: LinkedInProfileSnapshot, section: LinkedInProfileSection) => {
  if (section === 'headline') return Boolean(profile.headline.text);
  if (section === 'about') return Boolean(profile.about.text || profile.about.shortText);
  if (section === 'experience') return profile.experience.length > 0;
  if (section === 'education') return profile.education.length > 0;
  if (section === 'projects') return profile.projects.length > 0;
  if (section === 'skills') return profile.skills.some((item) => item.visible);
  if (section === 'featured') return profile.featured.length > 0;
  return profile.posts.some((item) => item.status !== 'archived');
};

export const linkedInProfileHasContent = (profile: LinkedInProfileSnapshot) => (
  LINKEDIN_PROFILE_SECTIONS.some((section) => profileSectionHasContent(profile, section))
);

export const createSnapshotVerification = (
  profile: LinkedInProfileSnapshot,
  populatedStatus: LinkedInSnapshotVerificationStatus = 'provisional',
): LinkedInSnapshotVerification => Object.fromEntries(
  LINKEDIN_PROFILE_SECTIONS.map((section) => [
    section,
    profileSectionHasContent(profile, section) ? populatedStatus : 'empty',
  ]),
) as LinkedInSnapshotVerification;

export const sanitizeLinkedInProfile = (value: unknown): LinkedInProfileSnapshot => {
  const source = asRecord(value);
  return {
    name: safeText(own(source, 'name'), 200),
    location: safeText(own(source, 'location'), 200),
    profileUrl: safeLinkedInProfileUrl(own(source, 'profileUrl')),
    headline: sanitizeHeadline(own(source, 'headline')),
    about: sanitizeAbout(own(source, 'about')),
    experience: sanitizeExperience(own(source, 'experience')),
    education: sanitizeEducation(own(source, 'education')),
    projects: sanitizeProjects(own(source, 'projects')),
    skills: sanitizeSkills(own(source, 'skills')),
    featured: sanitizeFeatured(own(source, 'featured')),
    posts: sanitizePosts(own(source, 'posts')),
    languages: safeTextList(own(source, 'languages'), 30, 150),
  };
};

const sanitizeSettings = (value: unknown): LinkedInWorkspaceSettings => {
  const source = asRecord(value);
  return {
    historyLimit: safeNumber(own(source, 'historyLimit'), DEFAULT_LINKEDIN_SETTINGS.historyLimit, 20, 500),
    headlineSoftLimit: safeNumber(own(source, 'headlineSoftLimit'), DEFAULT_LINKEDIN_SETTINGS.headlineSoftLimit, 80, 600),
    aboutSoftLimit: safeNumber(own(source, 'aboutSoftLimit'), DEFAULT_LINKEDIN_SETTINGS.aboutSoftLimit, 500, 12_000),
    primarySkillCount: safeNumber(own(source, 'primarySkillCount'), DEFAULT_LINKEDIN_SETTINGS.primarySkillCount, 1, 25),
    autosaveDelayMs: safeNumber(own(source, 'autosaveDelayMs'), DEFAULT_LINKEDIN_SETTINGS.autosaveDelayMs, 250, 3_000),
  };
};

const sanitizeSnapshotVerification = (
  value: unknown,
  profile: LinkedInProfileSnapshot,
): LinkedInSnapshotVerification => {
  const source = asRecord(value);
  const fallback = createSnapshotVerification(profile);
  return Object.fromEntries(LINKEDIN_PROFILE_SECTIONS.map((section) => [
    section,
    profileSectionHasContent(profile, section)
      ? safeEnum(own(source, section), snapshotVerificationValues, fallback[section])
      : 'empty',
  ])) as LinkedInSnapshotVerification;
};

const sanitizeSteps = (value: unknown): LinkedInUpdateStep[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.steps).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `step-${index + 1}`),
      section: safeEnum(own(source, 'section'), sectionValues, 'headline'),
      entityId: normalizeLinkedInId(own(source, 'entityId'), '') || undefined,
      label: safeText(own(source, 'label'), 250),
      status: safeEnum(own(source, 'status'), stepStatusValues, 'pending'),
      lastCopiedAt: safeTimestamp(own(source, 'lastCopiedAt')),
      appliedAt: safeTimestamp(own(source, 'appliedAt')),
      skippedAt: safeTimestamp(own(source, 'skippedAt')),
      notes: safeText(own(source, 'notes'), 2_000),
    };
  });
  return uniqueIds(items, 'step', (item) => item.id, (item, id) => ({ ...item, id }));
};

const sanitizeHistory = (value: unknown, workspaceId: string, limit: number): LinkedInChangeHistory[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(-Math.min(limit, LINKEDIN_STORAGE_LIMITS.history)).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `history-${index + 1}`),
      createdAt: safeTimestamp(own(source, 'createdAt'), new Date(0).toISOString()),
      section: safeEnum(own(source, 'section'), sectionValues, 'alignment'),
      entityId: normalizeLinkedInId(own(source, 'entityId'), ''),
      previousText: safeText(own(source, 'previousText'), 12_000),
      nextText: safeText(own(source, 'nextText'), 12_000),
      reason: safeText(own(source, 'reason'), 500),
      source: safeText(own(source, 'source'), 200),
      status: safeEnum(own(source, 'status'), stepStatusValues, 'pending'),
      workspaceId,
    };
  });
  return uniqueIds(items, 'history', (item) => item.id, (item, id) => ({ ...item, id }));
};

export const sanitizeEvidence = (value: unknown): LinkedInEvidence[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(0, LINKEDIN_STORAGE_LIMITS.evidence).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `evidence-${index + 1}`),
      type: safeEnum(own(source, 'type'), evidenceTypeValues, 'user'),
      label: safeText(own(source, 'label'), 250),
      description: safeText(own(source, 'description'), 8_000),
      source: safeText(own(source, 'source'), 500),
      reviewedAt: safeTimestamp(own(source, 'reviewedAt')),
      confidence: safeEnum(own(source, 'confidence'), ['low', 'medium', 'high'] as const, 'medium'),
      notes: safeText(own(source, 'notes'), 3_000),
    };
  }).filter((item) => item.label || item.description);
  return uniqueIds(items, 'evidence', (item) => item.id, (item, id) => ({ ...item, id }));
};

const sanitizeDismissedFindings = (value: unknown): LinkedInDismissedFinding[] => {
  if (!Array.isArray(value)) return [];
  const items = value.slice(-LINKEDIN_STORAGE_LIMITS.dismissedFindings).map((raw, index) => {
    const source = asRecord(raw);
    return {
      id: normalizeLinkedInId(own(source, 'id'), `finding-${index + 1}`),
      reason: safeText(own(source, 'reason'), 1_000),
      dismissedAt: safeTimestamp(own(source, 'dismissedAt'), new Date(0).toISOString()),
    };
  });
  return uniqueIds(items, 'finding', (item) => item.id, (item, id) => ({ ...item, id }));
};

export const migrateLinkedInWorkspace = (value: unknown): UnknownRecord => {
  const source = asRecord(value);
  const rawVersion = own(source, 'version');
  const version = rawVersion === undefined ? 0 : Number(rawVersion);
  if (!Number.isInteger(version) || version < 0) throw new Error('Versión de workspace inválida.');
  if (version > LINKEDIN_WORKSPACE_VERSION) {
    throw new Error(`Versión de workspace no soportada: ${version}.`);
  }
  if (version === LINKEDIN_WORKSPACE_VERSION) return source;

  return {
    ...source,
    version: LINKEDIN_WORKSPACE_VERSION,
    current: own(source, 'current') ?? own(source, 'snapshot') ?? {},
    draft: own(source, 'draft') ?? own(source, 'proposal') ?? {},
    settings: own(source, 'settings') ?? DEFAULT_LINKEDIN_SETTINGS,
    evidence: own(source, 'evidence') ?? [],
    dismissedFindings: own(source, 'dismissedFindings') ?? [],
    snapshotVerification: own(source, 'snapshotVerification') ?? {},
    lastBackupAt: own(source, 'lastBackupAt') ?? '',
  };
};

export const sanitizeLinkedInWorkspace = (value: unknown): LinkedInWorkspace => {
  const source = migrateLinkedInWorkspace(value);
  const now = new Date().toISOString();
  const label = safeText(own(source, 'label'), 150) || 'Perfil LinkedIn';
  const id = normalizeLinkedInId(own(source, 'id'), normalizeLinkedInId(label, 'linkedin-workspace'));
  const settings = sanitizeSettings(own(source, 'settings'));
  const profileUrl = safeLinkedInProfileUrl(own(source, 'profileUrl'));
  const current = sanitizeLinkedInProfile(own(source, 'current'));
  const draft = sanitizeLinkedInProfile(own(source, 'draft'));

  return {
    version: LINKEDIN_WORKSPACE_VERSION,
    id,
    label,
    createdAt: safeTimestamp(own(source, 'createdAt'), now),
    updatedAt: safeTimestamp(own(source, 'updatedAt'), now),
    targetRole: safeText(own(source, 'targetRole'), 250),
    profileUrl: profileUrl || draft.profileUrl || current.profileUrl,
    sourcePresetId: normalizeLinkedInId(own(source, 'sourcePresetId'), ''),
    snapshotVerification: sanitizeSnapshotVerification(own(source, 'snapshotVerification'), current),
    lastBackupAt: safeTimestamp(own(source, 'lastBackupAt')),
    current: { ...current, profileUrl: current.profileUrl || profileUrl },
    draft: { ...draft, profileUrl: draft.profileUrl || profileUrl },
    steps: sanitizeSteps(own(source, 'steps')),
    history: sanitizeHistory(own(source, 'history'), id, settings.historyLimit),
    settings,
    evidence: sanitizeEvidence(own(source, 'evidence')),
    dismissedFindings: sanitizeDismissedFindings(own(source, 'dismissedFindings')),
  };
};

const assertCollection = (
  source: UnknownRecord,
  key: string,
  limit: number,
  pathLabel: string,
  requireIds = false,
) => {
  const value = own(source, key);
  if (value === undefined) return;
  if (!Array.isArray(value)) throw new Error(`${pathLabel} debe ser una lista.`);
  if (value.length > limit) throw new Error(`${pathLabel} supera el máximo de ${limit} elementos.`);
  if (!requireIds) return;
  const used = new Set<string>();
  for (const rawItem of value) {
    if (!isSafeRecord(rawItem)) throw new Error(`${pathLabel} contiene una entidad inválida.`);
    const id = normalizeLinkedInId(own(rawItem, 'id'), '');
    if (!id) throw new Error(`${pathLabel} contiene una entidad sin ID.`);
    if (used.has(id)) throw new Error(`${pathLabel} contiene el ID duplicado ${id}.`);
    used.add(id);
  }
};

const assertProfileImportShape = (value: unknown, pathLabel: string) => {
  if (!isSafeRecord(value)) throw new Error(`${pathLabel} debe ser un objeto.`);
  assertCollection(value, 'experience', LINKEDIN_STORAGE_LIMITS.experience, `${pathLabel}.experience`, true);
  assertCollection(value, 'education', LINKEDIN_STORAGE_LIMITS.education, `${pathLabel}.education`, true);
  assertCollection(value, 'projects', LINKEDIN_STORAGE_LIMITS.projects, `${pathLabel}.projects`, true);
  assertCollection(value, 'skills', LINKEDIN_STORAGE_LIMITS.skills, `${pathLabel}.skills`, true);
  assertCollection(value, 'featured', LINKEDIN_STORAGE_LIMITS.featured, `${pathLabel}.featured`, true);
  assertCollection(value, 'posts', LINKEDIN_STORAGE_LIMITS.posts, `${pathLabel}.posts`, true);
  assertCollection(value, 'languages', 30, `${pathLabel}.languages`);
};

const assertWorkspaceImportShape = (source: UnknownRecord) => {
  assertProfileImportShape(own(source, 'current'), 'current');
  assertProfileImportShape(own(source, 'draft'), 'draft');
  assertCollection(source, 'steps', LINKEDIN_STORAGE_LIMITS.steps, 'steps', true);
  assertCollection(source, 'history', LINKEDIN_STORAGE_LIMITS.history, 'history', true);
  assertCollection(source, 'evidence', LINKEDIN_STORAGE_LIMITS.evidence, 'evidence', true);
  assertCollection(source, 'dismissedFindings', LINKEDIN_STORAGE_LIMITS.dismissedFindings, 'dismissedFindings', true);
};

export const parseLinkedInWorkspace = (value: unknown): LinkedInWorkspace => {
  let parsed = value;
  if (typeof value === 'string') {
    if (new TextEncoder().encode(value).byteLength > LINKEDIN_STORAGE_LIMITS.serializedBytes) {
      throw new Error('El workspace supera el tamaño máximo permitido.');
    }
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      throw new Error('El archivo no contiene JSON válido.');
    }
  }
  if (!isSafeRecord(parsed)) throw new Error('El workspace debe ser un objeto JSON válido.');
  let serialized: string;
  try {
    serialized = JSON.stringify(parsed);
  } catch {
    throw new Error('El workspace contiene una estructura no serializable.');
  }
  if (new TextEncoder().encode(serialized).byteLength > LINKEDIN_STORAGE_LIMITS.serializedBytes) {
    throw new Error('El workspace supera el tamaño máximo permitido.');
  }
  const rawVersion = own(parsed, 'version');
  const version = rawVersion === undefined ? 0 : Number(rawVersion);
  const hasCurrent = version === 0 ? own(parsed, 'snapshot') !== undefined || own(parsed, 'current') !== undefined : own(parsed, 'current') !== undefined;
  const hasDraft = version === 0 ? own(parsed, 'proposal') !== undefined || own(parsed, 'draft') !== undefined : own(parsed, 'draft') !== undefined;
  if (!hasCurrent || !hasDraft) {
    throw new Error('El archivo no contiene la estructura de un workspace LinkedIn.');
  }
  const migrated = migrateLinkedInWorkspace(parsed);
  const label = safeText(own(migrated, 'label'), 150);
  const id = normalizeLinkedInId(own(migrated, 'id'), '');
  if (!label || !id) throw new Error('El workspace no contiene una identidad válida.');
  assertWorkspaceImportShape(migrated);
  const workspace = sanitizeLinkedInWorkspace(migrated);
  if (!linkedInProfileHasContent(workspace.draft)) {
    throw new Error('Este workspace no tiene un borrador válido.');
  }
  return workspace;
};

export const parseLinkedInWorkspaceList = (value: unknown): LinkedInWorkspace[] => {
  if (typeof value === 'string') {
    if (new TextEncoder().encode(value).byteLength > LINKEDIN_STORAGE_LIMITS.serializedBytes) {
      throw new Error('El backup supera el tamaño máximo permitido.');
    }
    try {
      return parseLinkedInWorkspaceList(JSON.parse(value) as unknown);
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error('El archivo no contiene JSON válido.');
      throw error;
    }
  }
  const source = asRecord(value);
  const rawItems = Array.isArray(value)
    ? value
    : Array.isArray(own(source, 'workspaces'))
      ? own(source, 'workspaces') as unknown[]
      : [value];
  const parsed: LinkedInWorkspace[] = [];
  const used = new Set<string>();
  for (const item of rawItems.slice(0, LINKEDIN_STORAGE_LIMITS.workspaces)) {
    const workspace = parseLinkedInWorkspace(item);
    if (used.has(workspace.id)) throw new Error(`ID de workspace duplicado: ${workspace.id}.`);
    used.add(workspace.id);
    parsed.push(workspace);
  }
  return parsed;
};

export const sanitizeLinkedInPreferences = (value: unknown): LinkedInPreferences => {
  const source = asRecord(value);
  return {
    version: 1,
    lastSection: safeEnum(own(source, 'lastSection'), sectionValues, 'headline'),
    compactNavigation: safeBoolean(own(source, 'compactNavigation')),
    lastView: safeEnum(own(source, 'lastView'), ['profile', 'diff', 'alignment', 'wizard', 'evidence', 'history'] as const, 'profile'),
    lastStepId: normalizeLinkedInId(own(source, 'lastStepId'), ''),
    stepFilter: safeEnum(own(source, 'stepFilter'), ['all', ...stepStatusValues] as const, 'all'),
  };
};
