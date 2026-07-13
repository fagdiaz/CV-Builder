import type { CVData } from '../types/resume';

export const CURRENT_CV_STORAGE_KEY = 'cv_builder_current_cv';
export const LOCAL_PRESETS_STORAGE_KEY = 'cv_builder_local_presets';
export const THEME_STORAGE_KEY = 'cv_builder_accent_theme';

export interface AtsRules {
  requiredTerms: string[];
  forbiddenTerms: string[];
}

export interface CVPreset {
  version: 1;
  id: string;
  label: string;
  default?: boolean;
  data: CVData;
  ats?: AtsRules;
}

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null;

const asRecord = (value: unknown): UnknownRecord => (isRecord(value) ? value : {});

const normalizeAtsText = (value: string) => value
  .replace(/[\u00b7\u2022]/g, '|')
  .replace(/[\u2013\u2014]/g, '-');

const safeString = (value: unknown, maxLength: number) =>
  typeof value === 'string' ? normalizeAtsText(value.substring(0, maxLength)).trim() : '';

const safeBoolean = (value: unknown) => (typeof value === 'boolean' ? value : false);

const safeStringList = (value: unknown) => Array.isArray(value)
  ? value.map((item) => safeString(item, 200)).filter(Boolean).slice(0, 100)
  : [];

export const emptyData: CVData = {
  personalInfo: {
    name: '',
    title: '',
    email: '',
    phone: '',
    whatsapp: '',
    location: '',
    linkedin: '',
    github: '',
    website: '',
    profileImage: '',
  },
  summary: '',
  experience: [],
  education: [],
  courses: [],
  projects: [],
  skills: [],
  languages: [],
};

export const sanitizeCVData = (data: unknown): CVData => {
  const source = asRecord(data);
  const personalInfo = asRecord(source.personalInfo);

  const safePersonalInfo = {
    name: safeString(personalInfo.name, 100),
    title: safeString(personalInfo.title, 150),
    email: safeString(personalInfo.email, 100),
    phone: safeString(personalInfo.phone, 50),
    whatsapp: safeString(personalInfo.whatsapp, 50),
    location: safeString(personalInfo.location, 100),
    linkedin: safeString(personalInfo.linkedin, 200),
    github: safeString(personalInfo.github, 200),
    website: safeString(personalInfo.website, 200),
    profileImage: safeString(personalInfo.profileImage, 7_000_000),
  };

  const safeExperience = Array.isArray(source.experience)
    ? source.experience.map((rawItem, index: number) => {
        const item = asRecord(rawItem);
        return {
          id: safeString(item.id, 100) || `experience-${index}`,
          company: safeString(item.company, 100),
          role: safeString(item.role, 100),
          startDate: safeString(item.startDate, 30),
          endDate: safeString(item.endDate, 30),
          location: safeString(item.location, 100),
          description: safeString(item.description, 3000),
          hidden: safeBoolean(item.hidden),
        };
      })
    : [];

  const sanitizeEducation = (value: unknown, prefix: string) => Array.isArray(value)
    ? value.map((rawItem, index: number) => {
        const item = asRecord(rawItem);
        return {
          id: safeString(item.id, 100) || `${prefix}-${index}`,
          institution: safeString(item.institution, 100),
          degree: safeString(item.degree, 150),
          startDate: safeString(item.startDate, 30),
          endDate: safeString(item.endDate, 30),
          location: safeString(item.location, 100),
          description: safeString(item.description, 3000),
          hidden: safeBoolean(item.hidden),
        };
      })
    : [];

  const safeProjects = Array.isArray(source.projects)
    ? source.projects.map((rawItem, index: number) => {
        const item = asRecord(rawItem);
        return {
          id: safeString(item.id, 100) || `project-${index}`,
          name: safeString(item.name, 150),
          role: safeString(item.role, 150),
          startDate: safeString(item.startDate, 30),
          endDate: safeString(item.endDate, 30),
          url: safeString(item.url, 200),
          description: safeString(item.description, 3000),
          hidden: safeBoolean(item.hidden),
        };
      })
    : [];

  const safeSkills = Array.isArray(source.skills)
    ? source.skills.map((rawItem, index: number) => {
        const item = asRecord(rawItem);
        return {
          id: safeString(item.id, 100) || `skill-${index}`,
          name: safeString(item.name, 100),
          hidden: safeBoolean(item.hidden),
        };
      }).filter((item) => item.name)
    : [];

  const safeLanguages = Array.isArray(source.languages)
    ? source.languages.map((rawItem, index: number) => {
        const item = asRecord(rawItem);
        return {
          id: safeString(item.id, 100) || `language-${index}`,
          name: safeString(item.name, 100),
          level: safeString(item.level, 50),
          hidden: safeBoolean(item.hidden),
        };
      }).filter((item) => item.name)
    : [];

  return {
    layout: source.layout === 'compact' ? 'compact' : 'standard',
    personalInfo: safePersonalInfo,
    summary: safeString(source.summary, 3000),
    experience: safeExperience,
    education: sanitizeEducation(source.education, 'education'),
    courses: sanitizeEducation(source.courses, 'course'),
    projects: safeProjects,
    skills: safeSkills,
    languages: safeLanguages,
  };
};

export const hasCVContent = (data: CVData) => Boolean(
  data.personalInfo.name
  || data.summary
  || data.experience.length
  || data.education.length
  || data.projects.length,
);

export const slugifyPresetId = (value: string) => value
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .substring(0, 80) || `preset-${Date.now()}`;

export const parsePreset = (value: unknown, fallbackLabel = 'Versión local'): CVPreset => {
  const source = asRecord(value);
  const wrappedData = isRecord(source.data) ? source.data : source;
  const data = sanitizeCVData(wrappedData);
  if (!hasCVContent(data)) throw new Error('El archivo no contiene datos de CV reconocibles.');

  const label = safeString(source.label, 100)
    || safeString(data.personalInfo.title, 100)
    || safeString(fallbackLabel, 100)
    || 'Versión local';
  const ats = asRecord(source.ats);
  const requiredTerms = safeStringList(ats.requiredTerms);
  const forbiddenTerms = safeStringList(ats.forbiddenTerms);

  return {
    version: 1,
    id: slugifyPresetId(safeString(source.id, 100) || label),
    label,
    default: source.default === true,
    data,
    ...(requiredTerms.length || forbiddenTerms.length
      ? { ats: { requiredTerms, forbiddenTerms } }
      : {}),
  };
};

export const parsePresetList = (value: unknown): CVPreset[] => {
  if (!Array.isArray(value)) return [];
  const presets: CVPreset[] = [];
  for (const item of value) {
    try {
      presets.push(parsePreset(item));
    } catch {
      // A malformed local entry must not prevent the application from loading.
    }
  }
  return presets;
};

export const upsertPresets = (current: CVPreset[], incoming: CVPreset[]) => {
  const merged = new Map(current.map((preset) => [preset.id, preset]));
  for (const preset of incoming) merged.set(preset.id, preset);
  return Array.from(merged.values()).sort((a, b) => a.label.localeCompare(b.label, 'es'));
};
