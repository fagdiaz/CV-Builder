import type { CVData } from '../../../types/resume';
import type { Opportunity, OpportunityApplicationPack, OpportunityMatchFinding, OpportunityMessageDraft } from '../model/types';
import { createOpportunityCvDraft } from './cvAdapter';

const confirmedOrPlaceholder = (value: string, placeholder: string) => value.trim() || `[Confirmar ${placeholder}]`;

export const createOpportunityMessages = (
  opportunity: Opportunity,
  cv: CVData,
  findings: OpportunityMatchFinding[],
): OpportunityMessageDraft[] => {
  const now = new Date().toISOString();
  const role = confirmedOrPlaceholder(opportunity.title, 'cargo');
  const company = confirmedOrPlaceholder(opportunity.company, 'empresa');
  const contact = confirmedOrPlaceholder(opportunity.contact.name || opportunity.authorName, 'nombre del contacto');
  const backed = findings.filter((item) => item.status === 'backed').slice(0, 4).map((item) => item.requirement);
  const strengths = backed.length > 0 ? backed.join(', ') : '[Confirmar competencias relevantes]';
  const signature = confirmedOrPlaceholder(cv.personalInfo.name, 'nombre');
  return [
    { id: crypto.randomUUID(), kind: 'private-message', subject: '', updatedAt: now, body: `Hola ${contact}. Vi la oportunidad para ${role} en ${company}. Mi perfil cuenta con evidencia en ${strengths}. Me interesa conocer más sobre la posición y compartir mi CV. Gracias, ${signature}.` },
    { id: crypto.randomUUID(), kind: 'public-comment', subject: '', updatedAt: now, body: `Gracias por compartir la búsqueda de ${role}. Me interesa la oportunidad y voy a enviar mi postulación por el canal indicado.` },
    { id: crypto.randomUUID(), kind: 'connection', subject: '', updatedAt: now, body: `Hola ${contact}. Me interesa la búsqueda de ${role} que compartiste. Quisiera conectar para enviarte mi perfil. Gracias.` },
    { id: crypto.randomUUID(), kind: 'email', subject: `Postulación - ${role} - ${signature}`, updatedAt: now, body: `Hola ${contact},\n\nMe postulo a la posición de ${role} en ${company}. Mi perfil incluye experiencia y proyectos respaldados en ${strengths}. Adjunto mi CV para revisión.\n\nDisponibilidad: [Confirmar disponibilidad].\n\nQuedo disponible para ampliar información.\n\nSaludos,\n${signature}` },
    { id: crypto.randomUUID(), kind: 'form', subject: 'Respuestas para formulario', updatedAt: now, body: `Resumen profesional:\n${cv.summary || '[Confirmar resumen profesional]'}\n\nMotivación:\nMe interesa desarrollarme en la posición de ${role} y aportar conocimientos respaldados en ${strengths}.\n\nDisponibilidad: [Confirmar disponibilidad]\nModalidad: ${opportunity.workMode === 'unknown' ? '[Confirmar modalidad]' : opportunity.workMode}\nUbicación: ${cv.personalInfo.location || '[Confirmar ubicación]'}\nEstudios: ${cv.education[0]?.degree || '[Confirmar estudios]'}\nPretensión salarial: [Completar manualmente]` },
    { id: crypto.randomUUID(), kind: 'interview', subject: 'Argumentos para entrevista', updatedAt: now, body: `Por qué encaja:\n- Evidencia en ${strengths}.\n\nBrechas a explicar:\n${findings.filter((item) => item.status === 'not-backed').map((item) => `- ${item.requirement}: no está respaldado en el CV.`).join('\n') || '- No se identificaron brechas obligatorias confirmadas.'}\n\nPreguntas para recruiter:\n- ¿Cuáles son las responsabilidades prioritarias del rol?\n- ¿Cómo está compuesto el equipo?\n\nPreguntas técnicas:\n- ¿Qué versión y arquitectura de .NET utiliza el proyecto?\n- ¿Cómo gestionan pruebas, despliegues y mantenimiento?` },
  ];
};

export const createApplicationPack = (
  opportunity: Opportunity,
  cv: CVData,
  findings: OpportunityMatchFinding[],
  sourcePresetId = '',
): OpportunityApplicationPack => {
  const now = new Date().toISOString();
  const cvDraft = createOpportunityCvDraft(opportunity, cv, findings, sourcePresetId);
  return {
    version: 1, id: crypto.randomUUID(), opportunityId: opportunity.id, createdAt: now, updatedAt: now,
    summary: [opportunity.title, opportunity.company, opportunity.location].filter(Boolean).join(' - '),
    requirements: [...opportunity.requirements.map((item) => item.text), ...opportunity.technologies.map((item) => item.canonicalName)],
    matches: findings,
    gaps: findings.filter((item) => item.status === 'not-backed').map((item) => item.requirement),
    cvDraft,
    messages: createOpportunityMessages(opportunity, cv, findings),
    recruiter: structuredClone(opportunity.contact), applicationUrl: opportunity.applicationUrl || opportunity.sourceUrl,
    checklist: [
      'Revisar oportunidad', 'Confirmar fecha', 'Confirmar cargo y empresa', 'Revisar requisitos',
      'Comparar perfil', 'Adaptar CV', 'Generar PDF', 'Revisar mensaje', 'Revisar correo o formulario',
      'Abrir postulación', 'Marcar enviada',
    ].map((label) => ({ id: crypto.randomUUID(), label, status: 'pending' })),
    notes: '', pdfFilename: '',
  };
};
