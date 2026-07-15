import type { CVData } from '../../../types/resume';
import type { Opportunity, OpportunityCvChange, OpportunityCvDraft, OpportunityMatchFinding } from '../model/types';
import { normalizeForMatching } from '../model/taxonomy';

const relevance = (text: string, terms: string[]) => terms.reduce((score, term) => (
  normalizeForMatching(text).includes(normalizeForMatching(term)) ? score + 1 : score
), 0);

const stableReorder = <T,>(items: T[], score: (item: T) => number) => items
  .map((item, index) => ({ item, index, score: score(item) }))
  .sort((left, right) => right.score - left.score || left.index - right.index)
  .map(({ item }) => item);

export const createOpportunityCvDraft = (
  opportunity: Opportunity,
  cv: CVData,
  findings: OpportunityMatchFinding[],
  sourcePresetId = '',
): OpportunityCvDraft => {
  const baseCV = structuredClone(cv);
  const adaptedCV = structuredClone(cv);
  const backedTerms = findings
    .filter((finding) => ['backed', 'partial', 'introductory'].includes(finding.status))
    .map((finding) => finding.requirement)
    .filter(Boolean);
  const changes: OpportunityCvChange[] = [];
  const nextTitle = opportunity.title.trim();
  if (nextTitle && nextTitle !== adaptedCV.personalInfo.title) {
    changes.push({
      id: crypto.randomUUID(), field: 'personalInfo.title', before: adaptedCV.personalInfo.title, after: nextTitle,
      reason: 'Alinear el objetivo profesional con el cargo publicado.', requirement: nextTitle,
      evidence: 'El título describe el puesto objetivo; no declara experiencia laboral.', status: 'proposed',
    });
    adaptedCV.personalInfo.title = nextTitle;
  }
  const reorderedSkills = stableReorder(adaptedCV.skills, (item) => relevance(item.name, backedTerms));
  if (JSON.stringify(reorderedSkills) !== JSON.stringify(adaptedCV.skills)) {
    changes.push({ id: crypto.randomUUID(), field: 'skills', before: adaptedCV.skills.map((item) => item.name).join(', '), after: reorderedSkills.map((item) => item.name).join(', '), reason: 'Priorizar competencias respaldadas que aparecen en la publicación.', requirement: backedTerms.join(', '), evidence: 'Competencias ya presentes en el CV.', status: 'proposed' });
    adaptedCV.skills = reorderedSkills;
  }
  const reorderedProjects = stableReorder(adaptedCV.projects, (item) => relevance(`${item.name} ${item.role} ${item.description}`, backedTerms));
  if (JSON.stringify(reorderedProjects) !== JSON.stringify(adaptedCV.projects)) {
    changes.push({ id: crypto.randomUUID(), field: 'projects', before: adaptedCV.projects.map((item) => item.name).join(', '), after: reorderedProjects.map((item) => item.name).join(', '), reason: 'Mostrar primero los proyectos con evidencia técnica relevante.', requirement: backedTerms.join(', '), evidence: 'Contenido original de los proyectos.', status: 'proposed' });
    adaptedCV.projects = reorderedProjects;
  }
  const reorderedExperience = stableReorder(adaptedCV.experience, (item) => relevance(`${item.role} ${item.company} ${item.description}`, backedTerms));
  if (JSON.stringify(reorderedExperience) !== JSON.stringify(adaptedCV.experience)) {
    changes.push({ id: crypto.randomUUID(), field: 'experience', before: adaptedCV.experience.map((item) => item.role).join(', '), after: reorderedExperience.map((item) => item.role).join(', '), reason: 'Ordenar sin modificar funciones, empresas ni fechas.', requirement: backedTerms.join(', '), evidence: 'Experiencia ya documentada en el CV.', status: 'proposed' });
    adaptedCV.experience = reorderedExperience;
  }
  return {
    id: crypto.randomUUID(), opportunityId: opportunity.id, sourcePresetId, createdAt: new Date().toISOString(),
    baseCV, adaptedCV: structuredClone(baseCV), changes,
  };
};

export const rejectCvChange = (draft: OpportunityCvDraft, changeId: string): OpportunityCvDraft => {
  const change = draft.changes.find((item) => item.id === changeId);
  if (!change) return draft;
  const adaptedCV = structuredClone(draft.adaptedCV);
  if (change.field === 'personalInfo.title') adaptedCV.personalInfo.title = draft.baseCV.personalInfo.title;
  if (change.field === 'skills') adaptedCV.skills = structuredClone(draft.baseCV.skills);
  if (change.field === 'projects') adaptedCV.projects = structuredClone(draft.baseCV.projects);
  if (change.field === 'experience') adaptedCV.experience = structuredClone(draft.baseCV.experience);
  return { ...draft, adaptedCV, changes: draft.changes.map((item) => item.id === changeId ? { ...item, status: 'rejected' } : item) };
};

export const acceptCvChange = (draft: OpportunityCvDraft, changeId: string): OpportunityCvDraft => {
  const change = draft.changes.find((item) => item.id === changeId);
  if (!change) return draft;
  const applied = editCvChange(draft, changeId, change.after);
  return { ...applied, changes: applied.changes.map((item) => item.id === changeId ? { ...item, status: 'accepted' } : item) };
};

export const editCvChange = (draft: OpportunityCvDraft, changeId: string, requestedAfter: string): OpportunityCvDraft => {
  const change = draft.changes.find((item) => item.id === changeId);
  if (!change) return draft;
  const adaptedCV = structuredClone(draft.adaptedCV);
  const requestedNames = requestedAfter.split(',').map((item) => item.trim()).filter(Boolean);
  const reorderExisting = <T,>(items: T[], name: (item: T) => string) => {
    const byName = new Map(items.map((item) => [name(item).toLocaleLowerCase('es'), item]));
    const requested = requestedNames.map((item) => byName.get(item.toLocaleLowerCase('es'))).filter((item): item is T => Boolean(item));
    return [...requested, ...items.filter((item) => !requested.includes(item))];
  };
  if (change.field === 'personalInfo.title') adaptedCV.personalInfo.title = requestedAfter.trim().slice(0, 200);
  if (change.field === 'skills') adaptedCV.skills = reorderExisting(adaptedCV.skills, (item) => item.name);
  if (change.field === 'projects') adaptedCV.projects = reorderExisting(adaptedCV.projects, (item) => item.name);
  if (change.field === 'experience') adaptedCV.experience = reorderExisting(adaptedCV.experience, (item) => item.role);
  const after = change.field === 'personalInfo.title' ? adaptedCV.personalInfo.title
    : change.field === 'skills' ? adaptedCV.skills.map((item) => item.name).join(', ')
      : change.field === 'projects' ? adaptedCV.projects.map((item) => item.name).join(', ')
        : adaptedCV.experience.map((item) => item.role).join(', ');
  return { ...draft, adaptedCV, changes: draft.changes.map((item) => item.id === changeId ? { ...item, after, status: 'edited' } : item) };
};

export const restoreOpportunityCvDraft = (draft: OpportunityCvDraft): OpportunityCvDraft => ({
  ...draft, adaptedCV: structuredClone(draft.baseCV), changes: draft.changes.map((change) => ({ ...change, status: 'rejected' })),
});
