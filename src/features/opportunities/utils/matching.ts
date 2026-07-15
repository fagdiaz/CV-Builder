import type { CVData } from '../../../types/resume';
import type { Opportunity, OpportunityEvidence, OpportunityMatchFinding, OpportunityMatchStatus } from '../model/types';
import { findTechnology, normalizeForMatching, textContainsTerm } from '../model/taxonomy';

interface EvidenceSource { source: OpportunityEvidence['source']; label: string; text: string }

const cvEvidenceSources = (cv: CVData): EvidenceSource[] => [
  ...cv.skills.filter((item) => !item.hidden).map((item) => ({ source: 'skill' as const, label: item.name, text: item.name })),
  ...cv.projects.filter((item) => !item.hidden).map((item) => ({ source: 'project' as const, label: item.name, text: `${item.name} ${item.role} ${item.description}` })),
  ...cv.experience.filter((item) => !item.hidden).map((item) => ({ source: 'experience' as const, label: `${item.role} - ${item.company}`, text: `${item.role} ${item.company} ${item.description}` })),
  ...cv.education.filter((item) => !item.hidden).map((item) => ({ source: 'education' as const, label: item.degree, text: `${item.degree} ${item.institution} ${item.description}` })),
  ...cv.courses.filter((item) => !item.hidden).map((item) => ({ source: 'course' as const, label: item.degree, text: `${item.degree} ${item.institution} ${item.description}` })),
  { source: 'cv', label: 'Perfil profesional', text: cv.summary },
  ...cv.languages.filter((item) => !item.hidden).map((item) => ({ source: 'cv' as const, label: item.name, text: `${item.name} ${item.level}` })),
];

const classify = (requirement: string, sources: EvidenceSource[]): { status: OpportunityMatchStatus; sources: EvidenceSource[] } => {
  const taxon = findTechnology(requirement);
  const aliases = taxon?.aliases ?? [requirement];
  const matched = sources.filter((source) => aliases.some((alias) => textContainsTerm(source.text, alias)));
  if (matched.length === 0) return { status: requirement.trim() ? 'not-backed' : 'unknown', sources: [] };
  const introductory = matched.every((source) => /introduct|b[aá]sic|en formaci[oó]n|complementar/u.test(normalizeForMatching(source.text)));
  if (introductory) return { status: 'introductory', sources: matched };
  const onlyCourse = matched.every((source) => source.source === 'course');
  if (onlyCourse) return { status: 'partial', sources: matched };
  return { status: 'backed', sources: matched };
};

export const compareOpportunityWithCV = (opportunity: Opportunity, cv: CVData): OpportunityMatchFinding[] => {
  const sources = cvEvidenceSources(cv);
  const requirements = [
    ...opportunity.requirements,
    ...opportunity.technologies,
  ];
  return requirements.map((requirement) => {
    const result = classify(requirement.text, sources);
    const evidence = result.sources.slice(0, 6).map((source) => ({
      id: crypto.randomUUID(), source: source.source, label: source.label, excerpt: source.text.slice(0, 300),
    }));
    return {
      id: crypto.randomUUID(), requirementId: requirement.id, requirement: requirement.text,
      status: result.status,
      explanation: result.status === 'backed' ? 'Existe evidencia explícita en el CV.'
        : result.status === 'partial' ? 'Existe evidencia de formación, pero no experiencia profesional.'
          : result.status === 'introductory' ? 'El CV lo declara como conocimiento introductorio.'
            : result.status === 'not-backed' ? 'No se encontró evidencia explícita en el CV.' : 'No hay información suficiente.',
      evidence,
    };
  });
};
