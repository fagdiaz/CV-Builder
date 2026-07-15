import type { Opportunity, OpportunityRoleFamily, OpportunityTechnology } from '../model/types';
import { findTechnologiesInText, normalizeForMatching, textContainsTerm } from '../model/taxonomy';
import { parsePublishedDate } from './dates';
import { stripUnsafeControls } from './capture';

export interface OpportunityCaptureInput {
  text: string;
  url?: string;
  author?: string;
  date?: string;
  company?: string;
  notes?: string;
  source?: Opportunity['source'];
}

export const safeExternalUrl = (value: string) => {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
    return parsed.href;
  } catch { return ''; }
};

export const normalizeOpportunityText = (value: string) => stripUnsafeControls(value)
  .replace(/\r\n?/g, '\n')
  .replace(/[ \t]+/g, ' ')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

export const inferRoleFamily = (text: string): OpportunityRoleFamily => {
  const value = normalizeForMatching(text);
  if (/analista funcional/u.test(value)) return 'functional-analyst';
  if (/analista de sistemas/u.test(value)) return 'systems-analyst';
  if (/soporte de aplicaciones|application support/u.test(value)) return 'application-support';
  if (/qa funcional|qa manual/u.test(value)) return 'functional-qa';
  if (/analista tecnico/u.test(value)) return 'technical-analyst';
  if (/full stack|fullstack/u.test(value) && /junior|jr|trainee/u.test(value)) return 'fullstack-junior';
  if (/backend/u.test(value) && /\.net|dotnet/u.test(value)) return 'backend-dotnet';
  if (/c#|c sharp/u.test(value) && !/\.net|dotnet/u.test(value)) return 'csharp';
  if (/\.net|dotnet|asp\.net/u.test(value)) return 'dotnet';
  return 'other';
};

const firstMatch = (text: string, patterns: RegExp[]) => {
  for (const pattern of patterns) {
    const value = text.match(pattern)?.[1]?.trim().replace(/[.,;:]+$/u, '');
    if (value) return value.slice(0, 160);
  }
  return '';
};

const field = (value: string, evidence: string, confidence: 'low' | 'medium' | 'high' = 'medium') => ({
  value, evidence: evidence.slice(0, 300), confidence, confirmed: false,
});

export const extractOpportunity = (input: OpportunityCaptureInput, capturedAt = new Date().toISOString()): Opportunity => {
  const originalText = normalizeOpportunityText(input.text);
  const lines = originalText.split('\n').map((line) => line.trim()).filter(Boolean);
  const segments = originalText.split(/\n+|(?<=[.!?])\s+/u).map((segment) => segment.trim()).filter(Boolean);
  const title = firstMatch(originalText, [
    /(?:puesto|vacante|posición|rol)\s*[:-]\s*([^\n]{2,160})/iu,
    /((?:desarrollador(?:\/a)?\s+(?:backend\s+)?(?:\.net|c#|full\s*stack)|analista\s+(?:funcional|de\s+sistemas|técnico)|soporte\s+de\s+aplicaciones|qa\s+funcional)(?:\s+(?:trainee|junior|jr\.?))?)/iu,
  ]);
  const titleEvidence = segments.find((segment) => title && normalizeForMatching(segment).includes(normalizeForMatching(title))) ?? '';
  const company = input.company?.trim() || firstMatch(originalText, [
    /(?:empresa|compañía|company)\s*[:-]\s*([^\n.!?]{2,160})/iu,
  ]);
  const companyEvidence = input.company?.trim()
    || segments.find((segment) => company && normalizeForMatching(segment).includes(normalizeForMatching(company)))
    || '';
  const lower = normalizeForMatching(originalText);
  const sourceUrl = safeExternalUrl(input.url ?? '');
  const urls = Array.from(originalText.matchAll(/https:\/\/[^\s<>"']+/giu)).map((match) => safeExternalUrl(match[0])).filter(Boolean);
  const email = originalText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu)?.[0] ?? '';
  const workMode: Opportunity['workMode'] = /h[ií]brid|hybrid/u.test(lower) ? 'hybrid'
    : /remot|home office/u.test(lower) ? 'remote'
      : /presencial|onsite|on site/u.test(lower) ? 'onsite' : 'unknown';
  const seniority = firstMatch(originalText, [/(trainee|junior|jr\.?|semi senior|ssr\.?|senior|sr\.?)/iu]);
  const location = firstMatch(originalText, [
    /(?:ubicación|lugar|location)\s*[:-]\s*([^\n.!?]+)/iu,
    /\b(CABA|Ciudad\s+Autónoma\s+de\s+Buenos\s+Aires|Buenos\s+Aires|Argentina)\b/iu,
  ]);
  const dateEvidence = input.date?.trim() || originalText.match(/\b(?:hoy|ayer|today|yesterday|hace\s+\d{1,3}\s+(?:horas?|d[ií]as?)|\d{1,3}\s+(?:hours?|days?)\s+ago|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/iu)?.[0] || '';
  const dateInfo = parsePublishedDate(dateEvidence, capturedAt);
  const taxons = findTechnologiesInText(originalText);
  const technologies: OpportunityTechnology[] = taxons.map((taxon) => {
    const evidence = segments.find((segment) => taxon.aliases.some((alias) => textContainsTerm(segment, alias))) ?? taxon.name;
    const desired = /deseable|valorable|nice to have|plus|se valora|se valoran/u.test(normalizeForMatching(evidence));
    const required = /requisito|excluyente|must|required|buscamos|conocimientos en/u.test(normalizeForMatching(evidence));
    return {
      id: crypto.randomUUID(), text: taxon.name, canonicalName: taxon.name,
      kind: desired ? 'desired' : required ? 'required' : 'unknown',
      confirmed: false, confidence: 'medium', evidence: evidence.slice(0, 300),
    };
  });
  const requirementLines = segments.filter((line) => /requisit|excluyente|must|required|deseable|valorable|nice to have|se valora|se valoran|conocimientos en/u.test(normalizeForMatching(line))).slice(0, 40);
  const requirements = requirementLines.map((line) => ({
    id: crypto.randomUUID(), text: line.slice(0, 500),
    kind: /deseable|valorable|nice to have|plus|se valora|se valoran/u.test(normalizeForMatching(line)) ? 'desired' as const : /requisit|excluyente|must|required|buscamos|conocimientos en/u.test(normalizeForMatching(line)) ? 'required' as const : 'unknown' as const,
    confirmed: false, confidence: 'medium' as const, evidence: line.slice(0, 300),
  }));
  const responsibilities = lines.filter((line) => /desarroll|manteni|integraci|responsab|tareas?/u.test(normalizeForMatching(line))).slice(0, 20);
  const benefits = lines.filter((line) => /beneficio|ofrecemos|prepaga|vacaciones|capacitación/u.test(normalizeForMatching(line))).slice(0, 20);
  const applicationUrl = urls.find((url) => !url.includes('linkedin.com/posts/')) ?? sourceUrl;
  const roleFamily = inferRoleFamily(`${title} ${originalText}`);
  const status = originalText ? (dateInfo.recency === 'unknown' || !title || !company ? 'needs-review' : 'new') : 'needs-review';
  const id = crypto.randomUUID();
  return {
    id, version: 1, title, company, source: input.source ?? 'linkedin-post', sourceKind: 'informal-post', sourceUrl,
    originalText, normalizedText: normalizeForMatching(originalText), authorName: input.author?.trim().slice(0, 160) ?? '', authorRole: '', authorUrl: '',
    publishedAt: dateInfo.inferredAt, capturedAt, dateConfidence: dateInfo.confidence, dateInfo, location, workMode,
    employmentType: '', seniority, roleFamily, description: lines.slice(0, 4).join(' ').slice(0, 1200), requirements,
    technologies, responsibilities, benefits, contact: {
      name: input.author?.trim() ?? '', role: '', email, url: '',
      instructions: email ? 'Enviar CV por correo electrónico.' : applicationUrl ? 'Postularse mediante el enlace indicado.' : '',
    },
    applicationUrl, applicationMethod: email ? 'email' : applicationUrl ? 'external-url' : '', status, priority: 'medium',
    priorityResult: { level: 'medium', score: 0, factors: [] }, tags: [], notes: stripUnsafeControls(input.notes ?? '').slice(0, 4000),
    history: [{ id: crypto.randomUUID(), createdAt: capturedAt, action: 'captured', detail: 'Oportunidad capturada manualmente.', previousStatus: '', nextStatus: status }],
    duplicateOf: '', archivedAt: '',
    extraction: {
      title: field(title, titleEvidence, title ? 'medium' : 'low'), company: field(company, companyEvidence, company ? 'medium' : 'low'),
      authorName: field(input.author?.trim() ?? '', input.author?.trim() ?? '', input.author ? 'high' : 'low'),
      location: field(location, location, location ? 'medium' : 'low'), seniority: field(seniority, seniority, seniority ? 'high' : 'low'),
      workMode: field(workMode === 'unknown' ? '' : workMode, workMode === 'unknown' ? '' : workMode, workMode === 'unknown' ? 'low' : 'high'),
    },
    application: { status: 'not-started', appliedAt: '', pack: null },
  };
};
