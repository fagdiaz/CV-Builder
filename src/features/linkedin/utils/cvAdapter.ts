import type { CVData } from '../../../types/resume';
import {
  createEmptyLinkedInProfile,
  createLinkedInId,
  createSnapshotVerification,
  normalizeLinkedInId,
  safeHttpUrl,
  safeLinkedInProfileUrl,
  sanitizeLinkedInWorkspace,
} from '../model/schema';
import type {
  LinkedInEducationStatus,
  LinkedInEvidence,
  LinkedInProfileDraft,
  LinkedInSection,
  LinkedInSkillCategory,
  LinkedInUpdateStep,
  LinkedInWorkspace,
} from '../model/types';

export interface CreateWorkspaceFromCVOptions {
  label: string;
  targetRole: string;
  profileUrl: string;
  sourcePresetId?: string;
  currentInitialization?: 'empty' | 'provisional';
}

const normalizeExternalUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return safeHttpUrl(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
};

const cleanLines = (value: string) => value
  .split(/\r?\n/)
  .map((line) => line.replace(/^\s*[-*]\s*/, '').trim())
  .filter(Boolean);

const inferEducationStatus = (description: string, endDate: string): LinkedInEducationStatus => {
  const text = `${description} ${endDate}`.toLocaleLowerCase('es');
  if (/continuidad.+futura|carrera.+futura/.test(text)) return 'future';
  if (/defensa.+pendiente|pendiente.+defensa/.test(text)) return 'defense-pending';
  if (/final.+pendiente|materia.+pendiente|evaluaci[oó]n.+pendiente/.test(text)) return 'final-pending';
  if (/cursada.+completa|materias.+completas/.test(text)) return 'coursework-complete';
  if (/presente|en curso|cursando/.test(text)) return 'in-progress';
  return 'not-specified';
};

const skillCategory = (name: string): LinkedInSkillCategory => {
  const value = name.toLocaleLowerCase('es');
  if (/sql|database|datos|firebase|entity framework|linq/.test(value)) return 'data';
  if (/react|angular|css|html|frontend|javascript|typescript/.test(value)) return 'frontend';
  if (/c#|\.net|asp\.net|api|backend|node/.test(value)) return 'backend';
  if (/docker|cloud|azure|aws|infra/.test(value)) return 'infrastructure';
  if (/git|github|postman|scrum|jira/.test(value)) return 'tools';
  if (/sap|salesforce|procesos|operaciones/.test(value)) return 'corporate';
  return 'primary';
};

const buildHeadlineVariants = (cv: CVData, targetRole: string) => {
  const skills = cv.skills.filter((skill) => !skill.hidden).slice(0, 4).map((skill) => skill.name);
  const variants = new Set<string>();
  if (cv.personalInfo.title) variants.add(cv.personalInfo.title);
  if (targetRole) variants.add([targetRole, ...skills.slice(0, 3)].filter(Boolean).join(' | '));
  if (targetRole && cv.education[0]?.degree) {
    variants.add([targetRole, cv.education[0].degree, ...skills.slice(0, 2)].filter(Boolean).join(' | '));
  }
  return Array.from(variants).filter(Boolean).slice(0, 5);
};

const buildEvidence = (cv: CVData): LinkedInEvidence[] => {
  const evidence: LinkedInEvidence[] = [
    {
      id: 'evidence-cv-profile',
      type: 'cv',
      label: 'CV seleccionado',
      description: 'Datos de perfil, titular y resumen declarados en el CV fuente.',
      source: 'CVData local',
      reviewedAt: new Date().toISOString(),
      confidence: 'high',
      notes: '',
    },
  ];
  for (const item of cv.experience.filter((entry) => !entry.hidden)) {
    evidence.push({
      id: normalizeLinkedInId(`evidence-${item.id}`, createLinkedInId('evidence')),
      type: 'experience',
      label: `${item.role} - ${item.company}`,
      description: item.description,
      source: 'Experiencia del CV',
      reviewedAt: new Date().toISOString(),
      confidence: 'high',
      notes: '',
    });
  }
  for (const item of cv.education.filter((entry) => !entry.hidden)) {
    evidence.push({
      id: normalizeLinkedInId(`evidence-${item.id}`, createLinkedInId('evidence')),
      type: 'education',
      label: `${item.degree} - ${item.institution}`,
      description: item.description,
      source: 'Formación del CV',
      reviewedAt: new Date().toISOString(),
      confidence: 'high',
      notes: '',
    });
  }
  for (const item of cv.projects.filter((entry) => !entry.hidden)) {
    evidence.push({
      id: normalizeLinkedInId(`evidence-${item.id}`, createLinkedInId('evidence')),
      type: 'project',
      label: item.name,
      description: item.description,
      source: normalizeExternalUrl(item.url) || 'Proyecto del CV',
      reviewedAt: new Date().toISOString(),
      confidence: 'high',
      notes: '',
    });
  }
  return evidence;
};

export const profileTextForSection = (
  profile: LinkedInProfileDraft,
  section: LinkedInSection,
  entityId = '',
) => {
  if (section === 'headline') return profile.headline.text;
  if (section === 'about') return profile.about.text;
  if (section === 'experience') {
    const item = profile.experience.find((entry) => entry.id === entityId);
    return item ? `${item.title}\n${item.company}\n${item.proposedDescription || item.description}` : '';
  }
  if (section === 'education') {
    const item = profile.education.find((entry) => entry.id === entityId);
    return item ? `${item.degree}\n${item.institution}\n${item.description}` : '';
  }
  if (section === 'projects') {
    const item = profile.projects.find((entry) => entry.id === entityId);
    return item
      ? [item.name, item.role, item.shortDescription, item.description, item.url].filter(Boolean).join('\n')
      : '';
  }
  if (section === 'skills') {
    const skills = entityId
      ? profile.skills.filter((entry) => entry.id === entityId)
      : profile.skills.filter((entry) => entry.visible);
    return skills.sort((a, b) => a.priority - b.priority).map((entry) => entry.name).join(', ');
  }
  if (section === 'featured') {
    const item = profile.featured.find((entry) => entry.id === entityId);
    return item ? [item.title, item.description, item.url].filter(Boolean).join('\n') : '';
  }
  if (section === 'posts') {
    const item = profile.posts.find((entry) => entry.id === entityId);
    return item?.body ?? '';
  }
  return '';
};

export const buildUpdateSteps = (profile: LinkedInProfileDraft): LinkedInUpdateStep[] => {
  const base = (section: LinkedInSection, label: string, entityId?: string): LinkedInUpdateStep => ({
    id: normalizeLinkedInId(`step-${section}-${entityId || 'main'}`, createLinkedInId('step')),
    section,
    ...(entityId ? { entityId } : {}),
    label,
    status: profileTextForSection(profile, section, entityId) ? 'ready' : 'pending',
    lastCopiedAt: '',
    appliedAt: '',
    skippedAt: '',
    notes: '',
  });

  return [
    base('headline', 'Revisar titular'),
    base('about', 'Revisar Acerca de'),
    ...profile.experience.map((item) => base('experience', `Experiencia: ${item.title || item.company}`, item.id)),
    ...profile.education.map((item) => base('education', `Formación: ${item.degree || item.institution}`, item.id)),
    ...profile.projects.map((item) => base('projects', `Proyecto: ${item.name}`, item.id)),
    base('skills', 'Revisar aptitudes'),
    ...profile.featured.map((item) => base('featured', `Destacado: ${item.title}`, item.id)),
    ...profile.posts.map((item) => base('posts', `Publicación: ${item.internalTitle}`, item.id)),
    base('alignment', 'Auditoría final'),
  ];
};

export const adaptCVToLinkedInDraft = (
  cv: CVData,
  targetRole: string,
  profileUrl: string,
): LinkedInProfileDraft => {
  const profile = createEmptyLinkedInProfile();
  const headlineVariants = buildHeadlineVariants(cv, targetRole);
  const headline = headlineVariants[0] ?? '';
  const visibleSkills = cv.skills.filter((item) => !item.hidden);
  const projectIds = cv.projects.filter((item) => !item.hidden).map((item) => normalizeLinkedInId(item.id, createLinkedInId('project')));

  profile.name = cv.personalInfo.name;
  profile.location = cv.personalInfo.location;
  profile.profileUrl = safeLinkedInProfileUrl(profileUrl || normalizeExternalUrl(cv.personalInfo.linkedin));
  profile.headline = { text: headline, originalProposal: headline, variants: headlineVariants };
  profile.about = {
    text: cv.summary,
    shortText: cv.summary.length > 600 ? `${cv.summary.slice(0, 597).trim()}...` : cv.summary,
    originalProposal: cv.summary,
  };
  profile.experience = cv.experience.filter((item) => !item.hidden).map((item) => ({
    id: normalizeLinkedInId(item.id, createLinkedInId('experience')),
    title: item.role,
    company: item.company,
    employmentType: '',
    location: item.location,
    startDate: item.startDate,
    endDate: item.endDate,
    current: /presente|actual/i.test(item.endDate),
    description: item.description,
    proposedDescription: item.description,
    skillIds: [],
    evidenceIds: [normalizeLinkedInId(`evidence-${item.id}`, '')].filter(Boolean),
    intentionalDifference: false,
  }));
  profile.education = cv.education.filter((item) => !item.hidden).map((item) => ({
    id: normalizeLinkedInId(item.id, createLinkedInId('education')),
    institution: item.institution,
    degree: item.degree,
    fieldOfStudy: '',
    startDate: item.startDate,
    endDate: item.endDate,
    status: inferEducationStatus(item.description, item.endDate),
    description: item.description,
    capstoneProject: '',
    activities: '',
    skillIds: [],
    evidenceIds: [normalizeLinkedInId(`evidence-${item.id}`, '')].filter(Boolean),
    intentionalDifference: false,
  }));
  profile.projects = cv.projects.filter((item) => !item.hidden).map((item, index) => {
    const lines = cleanLines(item.description);
    const technologies = item.role.split(/[|,]/).map((part) => part.trim()).filter(Boolean);
    return {
      id: projectIds[index],
      name: item.name,
      status: '',
      role: item.role,
      context: 'Derivado del CV seleccionado',
      shortDescription: lines[0] ?? '',
      description: item.description,
      technologies,
      responsibilities: lines.slice(1),
      results: [],
      url: normalizeExternalUrl(item.url),
      date: [item.startDate, item.endDate].filter(Boolean).join(' - '),
      evidenceIds: [normalizeLinkedInId(`evidence-${item.id}`, '')].filter(Boolean),
      skillIds: [],
      featuredRecommended: Boolean(item.url),
      order: index,
      kind: 'unspecified' as const,
      intentionalDifference: false,
    };
  });
  profile.skills = visibleSkills.map((item, index) => ({
    id: normalizeLinkedInId(item.id, createLinkedInId('skill')),
    name: item.name,
    category: skillCategory(item.name),
    priority: index + 1,
    declaredLevel: '',
    evidenceIds: ['evidence-cv-profile'],
    origin: 'CV seleccionado',
    visible: true,
    projectIds: [],
    experienceIds: [],
    educationIds: [],
    updateStatus: 'pending' as const,
  }));
  profile.featured = profile.projects.filter((item) => item.url).map((item, index) => ({
    id: normalizeLinkedInId(`featured-${item.id}`, createLinkedInId('featured')),
    title: item.name,
    description: item.shortDescription,
    url: item.url,
    type: 'project' as const,
    order: index,
    evidenceIds: item.evidenceIds,
    status: 'pending' as const,
  }));
  const extraLinks = [
    { title: 'Repositorio principal', url: normalizeExternalUrl(cv.personalInfo.github), type: 'repository' as const },
    { title: 'Portfolio', url: normalizeExternalUrl(cv.personalInfo.website ?? ''), type: 'portfolio' as const },
  ].filter((item) => item.url);
  profile.featured.push(...extraLinks.map((item, index) => ({
    id: createLinkedInId('featured'),
    title: item.title,
    description: '',
    url: item.url,
    type: item.type,
    order: profile.featured.length + index,
    evidenceIds: ['evidence-cv-profile'],
    status: 'pending' as const,
  })));
  profile.languages = cv.languages.filter((item) => !item.hidden).map((item) => (
    [item.name, item.level].filter(Boolean).join(': ')
  ));
  return profile;
};

export const createWorkspaceFromCV = (
  cv: CVData,
  options: CreateWorkspaceFromCVOptions,
): LinkedInWorkspace => {
  const now = new Date().toISOString();
  const draft = adaptCVToLinkedInDraft(cv, options.targetRole, options.profileUrl);
  const provisional = options.currentInitialization === 'provisional';
  const current = provisional
    ? structuredClone(draft)
    : { ...createEmptyLinkedInProfile(), name: cv.personalInfo.name, profileUrl: draft.profileUrl };
  const id = createLinkedInId('linkedin');
  return sanitizeLinkedInWorkspace({
    version: 2,
    id,
    label: options.label,
    createdAt: now,
    updatedAt: now,
    targetRole: options.targetRole,
    profileUrl: draft.profileUrl,
    sourcePresetId: options.sourcePresetId ?? '',
    current,
    snapshotVerification: createSnapshotVerification(current, provisional ? 'provisional' : 'empty'),
    lastBackupAt: '',
    draft,
    steps: buildUpdateSteps(draft),
    history: [],
    settings: undefined,
    evidence: buildEvidence(cv),
    dismissedFindings: [],
  });
};
