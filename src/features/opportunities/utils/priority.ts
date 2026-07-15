import type { Opportunity, OpportunityMatchFinding, OpportunityPriorityResult } from '../model/types';

export const DEFAULT_PRIORITY_WEIGHTS: Record<string, number> = {
  recent: 3, directContact: 2, informalPost: 1, roleMatch: 3, compatibleSeniority: 2,
  backedRequirement: 1, backedTechnology: 1, unknownDate: -1, old: -4, missingRequirement: -2,
};

export const calculateOpportunityPriority = (
  opportunity: Opportunity,
  findings: OpportunityMatchFinding[] = [],
  weights = DEFAULT_PRIORITY_WEIGHTS,
): OpportunityPriorityResult => {
  const backedRequirements = findings.filter((item) => item.status === 'backed').length;
  const missingRequirements = findings.filter((item) => item.status === 'not-backed').length;
  const factors = [
    { id: 'recent', label: 'Publicación reciente', applied: opportunity.dateInfo.recency === 'recent', reason: opportunity.dateInfo.recency === 'recent' ? 'La fecha inferida está dentro de los últimos 7 días.' : 'No se confirmó como reciente.' },
    { id: 'directContact', label: 'Contacto directo', applied: opportunity.sourceKind === 'direct-contact' || Boolean(opportunity.contact.email), reason: 'Existe un contacto explícito para la postulación.' },
    { id: 'informalPost', label: 'Publicación informal', applied: opportunity.sourceKind === 'informal-post', reason: 'La fuente fue clasificada como publicación informal.' },
    { id: 'roleMatch', label: 'Familia de rol objetivo', applied: opportunity.roleFamily !== 'other', reason: `Familia detectada: ${opportunity.roleFamily}.` },
    { id: 'compatibleSeniority', label: 'Seniority trainee/junior', applied: /trainee|junior|jr/iu.test(opportunity.seniority), reason: opportunity.seniority || 'Seniority no indicado.' },
    { id: 'backedRequirement', label: 'Requisitos respaldados', applied: backedRequirements > 0, reason: `${backedRequirements} requisito(s) con evidencia.`, multiplier: Math.min(backedRequirements, 4) },
    { id: 'backedTechnology', label: 'Tecnologías principales', applied: opportunity.technologies.length > 0 && backedRequirements > 0, reason: 'Hay tecnologías de la publicación respaldadas por el CV.', multiplier: 1 },
    { id: 'missingRequirement', label: 'Brechas obligatorias', applied: missingRequirements > 0, reason: `${missingRequirements} requisito(s) sin respaldo.`, multiplier: Math.min(missingRequirements, 4) },
    { id: 'unknownDate', label: 'Fecha desconocida', applied: opportunity.dateInfo.recency === 'unknown', reason: 'La fecha necesita confirmación.', multiplier: 1 },
    { id: 'old', label: 'Publicación antigua', applied: opportunity.dateInfo.recency === 'old', reason: 'La publicación supera los 7 días.', multiplier: 1 },
  ].map((factor) => ({
    id: factor.id, label: factor.label, applied: factor.applied, reason: factor.reason,
    weight: factor.applied ? (weights[factor.id] ?? 0) * ('multiplier' in factor ? factor.multiplier ?? 1 : 1) : 0,
  }));
  const score = factors.reduce((total, factor) => total + factor.weight, 0);
  return { level: score >= 7 ? 'high' : score >= 2 ? 'medium' : 'low', score, factors };
};
