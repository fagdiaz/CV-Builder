import type { CVData } from '../../../types/resume';
import type {
  LinkedInAlignmentFinding,
  LinkedInSection,
  LinkedInSeverity,
  LinkedInWorkspace,
} from '../model/types';
import { safeHttpUrl } from '../model/schema';

const normalize = (value: string) => value
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .replace(/[^a-z0-9]+/gi, ' ')
  .trim()
  .toLowerCase();

const includesEither = (left: string, right: string) => {
  const a = normalize(left);
  const b = normalize(right);
  return Boolean(a && b && (a.includes(b) || b.includes(a)));
};

const findingId = (section: LinkedInSection, key: string) => (
  `${section}-${key}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
);

const makeFinding = (
  severity: LinkedInSeverity,
  section: LinkedInSection,
  key: string,
  description: string,
  cvValue: string,
  linkedInValue: string,
  recommendation: string,
): LinkedInAlignmentFinding => ({
  id: findingId(section, key),
  severity,
  section,
  description,
  cvValue,
  linkedInValue,
  recommendation,
  status: 'open',
});

const dateContradiction = (leftStart: string, leftEnd: string, rightStart: string, rightEnd: string) => (
  Boolean(leftStart && rightStart && normalize(leftStart) !== normalize(rightStart))
  || Boolean(leftEnd && rightEnd && normalize(leftEnd) !== normalize(rightEnd))
);

export const auditLinkedInAlignment = (
  cv: CVData,
  workspace: LinkedInWorkspace,
): LinkedInAlignmentFinding[] => {
  const profile = workspace.draft;
  const findings: LinkedInAlignmentFinding[] = [];
  const dismissed = new Set(workspace.dismissedFindings.map((item) => item.id));

  if (cv.personalInfo.name && !includesEither(cv.personalInfo.name, profile.name)) {
    findings.push(makeFinding(
      'error', 'headline', 'name', 'El nombre del borrador no coincide con el CV.',
      cv.personalInfo.name, profile.name, 'Revisar el nombre antes de actualizar el perfil.',
    ));
  }
  if (cv.personalInfo.location && profile.location && !includesEither(cv.personalInfo.location, profile.location)) {
    findings.push(makeFinding(
      'warning', 'headline', 'location', 'La ubicación difiere del CV.',
      cv.personalInfo.location, profile.location, 'Confirmar si la diferencia es intencional.',
    ));
  }
  if (!profile.headline.text) {
    findings.push(makeFinding(
      'warning', 'headline', 'missing', 'El borrador no tiene titular.', cv.personalInfo.title, '',
      'Preparar un titular basado únicamente en el puesto objetivo y competencias respaldadas.',
    ));
  }
  if (!profile.about.text) {
    findings.push(makeFinding(
      'warning', 'about', 'missing', 'El borrador no tiene texto Acerca de.', cv.summary, '',
      'Usar el resumen del CV como punto de partida y revisarlo manualmente.',
    ));
  }

  const exaggeratedPattern = /\b(experto|experta|dominio avanzado|amplia experiencia|referente|especialista consolidado)\b/i;
  const genericPattern = /\b(apasionad[oa] por la tecnolog[ií]a|profesional proactiv[oa]|orientad[oa] a resultados|aportar valor desde el primer d[ií]a)\b/i;
  if (exaggeratedPattern.test(profile.about.text)) {
    findings.push(makeFinding(
      'warning', 'about', 'exaggerated', 'El texto contiene una afirmación potencialmente exagerada.',
      cv.summary, profile.about.text, 'Conservar solo afirmaciones respaldadas por evidencia explícita.',
    ));
  }
  if (genericPattern.test(profile.about.text)) {
    findings.push(makeFinding(
      'info', 'about', 'generic', 'El texto contiene una frase editorial genérica.',
      cv.summary, profile.about.text, 'Reemplazarla por hechos, proyectos o responsabilidades concretas.',
    ));
  }

  for (const cvItem of cv.experience.filter((item) => !item.hidden)) {
    const match = profile.experience.find((item) => includesEither(cvItem.company, item.company));
    if (!match) {
      findings.push(makeFinding(
        'warning', 'experience', `missing-${cvItem.id}`, 'Falta una experiencia presente en el CV.',
        `${cvItem.role} - ${cvItem.company}`, '', 'Agregarla o registrar que la omisión es intencional.',
      ));
      continue;
    }
    if (!includesEither(cvItem.role, match.title) && !match.intentionalDifference) {
      findings.push(makeFinding(
        'warning', 'experience', `role-${cvItem.id}`, 'El cargo difiere para la misma empresa.',
        cvItem.role, match.title, 'Confirmar el cargo o marcar la diferencia como intencional.',
      ));
    }
    if (dateContradiction(cvItem.startDate, cvItem.endDate, match.startDate, match.endDate)) {
      findings.push(makeFinding(
        'error', 'experience', `dates-${cvItem.id}`, 'Las fechas laborales se contradicen.',
        `${cvItem.startDate} - ${cvItem.endDate}`, `${match.startDate} - ${match.endDate}`,
        'Verificar las fechas contra documentación o datos proporcionados por el usuario.',
      ));
    }
    const cvTechnicalRole = /desarroll|program|software|ingenier/i.test(cvItem.role);
    const linkedInTechnicalRole = /desarroll|program|software|ingenier/i.test(match.title);
    if (!cvTechnicalRole && linkedInTechnicalRole && !match.intentionalDifference) {
      findings.push(makeFinding(
        'error', 'experience', `role-elevation-${cvItem.id}`,
        'Un cargo no técnico del CV aparece presentado como desarrollo.',
        cvItem.role, match.title, 'No elevar el cargo; explicar por separado las tareas técnicas verificables.',
      ));
    }
  }

  for (const item of profile.experience) {
    if (item.intentionalDifference) continue;
    const match = cv.experience.find((cvItem) => !cvItem.hidden && includesEither(cvItem.company, item.company));
    if (!match) {
      findings.push(makeFinding(
        'info', 'experience', `extra-${item.id}`, 'LinkedIn contiene una experiencia que no figura en el CV.',
        '', `${item.title} - ${item.company}`, 'Confirmar si debe permanecer solo en LinkedIn.',
      ));
    }
  }

  for (const cvItem of cv.education.filter((item) => !item.hidden)) {
    const match = profile.education.find((item) => includesEither(cvItem.institution, item.institution));
    if (!match) {
      findings.push(makeFinding(
        'warning', 'education', `missing-${cvItem.id}`, 'Falta una formación presente en el CV.',
        `${cvItem.degree} - ${cvItem.institution}`, '', 'Agregarla o registrar una omisión intencional.',
      ));
      continue;
    }
    const cvPending = /pendiente|en curso|presente|defensa|cursada completa/i.test(`${cvItem.description} ${cvItem.endDate}`);
    if (cvPending && match.status === 'graduated') {
      findings.push(makeFinding(
        'error', 'education', `status-${cvItem.id}`, 'El borrador indica graduación pero el CV describe una instancia pendiente.',
        cvItem.description || cvItem.endDate, match.status,
        'No declarar graduación hasta contar con evidencia de finalización.',
      ));
    }
    if (match.status === 'future' && !/futur|pr[oó]xim|continuidad/i.test(cvItem.description)) {
      findings.push(makeFinding(
        'warning', 'education', `future-${cvItem.id}`, 'La formación está marcada como futura sin respaldo explícito en el CV.',
        cvItem.description, match.status, 'Confirmar el plan académico antes de publicarlo.',
      ));
    }
  }

  for (const cvItem of cv.projects.filter((item) => !item.hidden)) {
    if (!profile.projects.some((item) => includesEither(cvItem.name, item.name))) {
      findings.push(makeFinding(
        'warning', 'projects', `missing-${cvItem.id}`, 'Falta un proyecto presente en el CV.',
        cvItem.name, '', 'Agregar el proyecto o registrar por qué no se mostrará en LinkedIn.',
      ));
    }
  }

  const cvSkills = new Set(cv.skills.filter((item) => !item.hidden).map((item) => normalize(item.name)));
  const evidenceIds = new Set(workspace.evidence.map((item) => item.id));
  for (const skill of profile.skills.filter((item) => item.visible)) {
    const supportedByCV = cvSkills.has(normalize(skill.name));
    const supportedByEvidence = skill.evidenceIds.some((id) => evidenceIds.has(id));
    if (!supportedByCV && !supportedByEvidence) {
      findings.push(makeFinding(
        'warning', 'skills', `unsupported-${skill.id}`, 'La aptitud no tiene respaldo en el CV ni evidencia asociada.',
        '', skill.name, 'Asociar evidencia o mantener la aptitud oculta.',
      ));
    }
  }

  for (const item of profile.featured) {
    if (item.url && !safeHttpUrl(item.url)) {
      findings.push(makeFinding(
        'error', 'featured', `url-${item.id}`, 'El elemento destacado tiene una URL inválida.',
        '', item.url, 'Usar una URL HTTP o HTTPS válida.',
      ));
    }
  }

  const provisionalSections = Object.entries(workspace.snapshotVerification)
    .filter(([, status]) => status === 'provisional')
    .map(([section]) => section);
  if (provisionalSections.length > 0) {
    findings.push(makeFinding(
      'warning', 'alignment', 'snapshot-provisional',
      'El snapshot actual todavía contiene secciones usadas como base provisional.',
      '', provisionalSections.join(', '),
      'Verificar manualmente esas secciones antes de considerar completo el estado actual.',
    ));
  }

  return findings.map((finding) => (
    dismissed.has(finding.id) ? { ...finding, status: 'dismissed' as const } : finding
  ));
};

export const summarizeAlignment = (findings: LinkedInAlignmentFinding[]) => ({
  errors: findings.filter((item) => item.status === 'open' && item.severity === 'error').length,
  warnings: findings.filter((item) => item.status === 'open' && item.severity === 'warning').length,
  info: findings.filter((item) => item.status === 'open' && item.severity === 'info').length,
  dismissed: findings.filter((item) => item.status === 'dismissed').length,
});
