export interface PersonalInfo {
  name: string;
  title: string;
  email: string;
  phone: string;
  whatsapp?: string;
  location: string;
  linkedin: string;
  github: string;
  website?: string;
  profileImage?: string;
}

export interface WorkExperience {
  id: string;
  company: string;
  role: string;
  startDate: string;
  endDate: string;
  location: string;
  description: string;
  hidden?: boolean;
}

export interface Education {
  id: string;
  institution: string;
  degree: string;
  startDate: string;
  endDate: string;
  location: string;
  description: string;
  hidden?: boolean;
}

export interface Project {
  id: string;
  name: string;
  role: string;
  startDate: string;
  endDate: string;
  url: string;
  description: string;
  hidden?: boolean;
}

export interface Skill {
  id: string;
  name: string;
  hidden?: boolean;
}

export interface Language {
  id: string;
  name: string;
  level: string;
  hidden?: boolean;
}

export type AccentTheme = 'graphite' | 'deepTeal' | 'navyInk' | 'mutedOlive';

export interface CVData {
  layout?: 'standard' | 'compact';
  personalInfo: PersonalInfo;
  summary: string;
  experience: WorkExperience[];
  education: Education[];
  courses: Education[];
  projects: Project[];
  skills: Skill[];
  languages: Language[];
}
