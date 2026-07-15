import type { Opportunity } from '../model/types';

export interface DuplicateFinding {
  opportunityId: string;
  duplicateId: string;
  confidence: 'high' | 'medium' | 'low';
  reasons: string[];
}

export const normalizedOpportunityUrl = (value: string) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return '';
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|trk|tracking|ref)/iu.test(key)) url.searchParams.delete(key);
    }
    return `${url.hostname.toLocaleLowerCase('en')}${url.pathname.replace(/\/$/u, '')}${url.search}`;
  } catch { return ''; }
};

export const textFingerprint = (value: string) => value
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es')
  .replace(/https?:\/\/\S+/gu, ' ').replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 10_000);

const tokens = (value: string) => new Set(textFingerprint(value).split(' ').filter((token) => token.length > 2));

export const simpleTextSimilarity = (left: string, right: string) => {
  const a = tokens(left);
  const b = tokens(right);
  if (a.size < 4 || b.size < 4) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  return (2 * shared) / (a.size + b.size);
};

export const findDuplicate = (candidate: Opportunity, existing: Opportunity[]): DuplicateFinding | null => {
  for (const item of existing) {
    if (item.id === candidate.id) continue;
    const reasons: string[] = [];
    const candidateUrl = normalizedOpportunityUrl(candidate.sourceUrl || candidate.applicationUrl);
    const itemUrl = normalizedOpportunityUrl(item.sourceUrl || item.applicationUrl);
    if (candidateUrl && candidateUrl === itemUrl) reasons.push('Coincide la URL normalizada.');
    const exactText = textFingerprint(candidate.originalText);
    if (exactText.length > 80 && exactText === textFingerprint(item.originalText)) reasons.push('Coincide la huella del texto.');
    const sameRoleCompany = candidate.title && candidate.company
      && textFingerprint(candidate.title) === textFingerprint(item.title)
      && textFingerprint(candidate.company) === textFingerprint(item.company);
    if (sameRoleCompany) reasons.push('Coinciden cargo y empresa.');
    if (candidate.contact.email && candidate.contact.email.toLocaleLowerCase('en') === item.contact.email.toLocaleLowerCase('en')) reasons.push('Coincide el email de contacto.');
    const similarity = simpleTextSimilarity(candidate.originalText, item.originalText);
    if (similarity >= 0.82) reasons.push(`El texto comparte términos relevantes (${Math.round(similarity * 100)} de 100).`);
    if (reasons.length > 0) return {
      opportunityId: candidate.id, duplicateId: item.id,
      confidence: reasons.some((reason) => /URL|huella/u.test(reason)) ? 'high' : reasons.length >= 2 ? 'medium' : 'low', reasons,
    };
  }
  return null;
};

export const mergeOpportunities = (current: Opportunity, incoming: Opportunity): Opportunity => {
  const date = current.dateInfo.confidence === 'high' ? current.dateInfo : incoming.dateInfo.confidence === 'high' ? incoming.dateInfo : current.dateInfo;
  const sources = [current.sourceUrl, incoming.sourceUrl].filter(Boolean);
  const mergedText = current.originalText === incoming.originalText ? current.originalText : `${current.originalText}\n\n--- FUENTE ADICIONAL ---\n\n${incoming.originalText}`;
  return {
    ...current,
    title: current.title || incoming.title,
    company: current.company || incoming.company,
    originalText: mergedText,
    sourceUrl: sources[0] ?? '',
    publishedAt: date.inferredAt,
    dateInfo: date,
    dateConfidence: date.confidence,
    requirements: [...current.requirements, ...incoming.requirements.filter((next) => !current.requirements.some((item) => item.text === next.text))],
    technologies: [...current.technologies, ...incoming.technologies.filter((next) => !current.technologies.some((item) => item.canonicalName === next.canonicalName))],
    notes: [current.notes, incoming.notes, sources.length > 1 ? `Fuentes: ${sources.join(' | ')}` : ''].filter(Boolean).join('\n'),
    contact: {
      name: current.contact.name || incoming.contact.name,
      role: current.contact.role || incoming.contact.role,
      email: current.contact.email || incoming.contact.email,
      url: current.contact.url || incoming.contact.url,
      instructions: [current.contact.instructions, incoming.contact.instructions].filter(Boolean).join(' | '),
    },
    history: [...current.history, ...incoming.history, {
      id: crypto.randomUUID(), createdAt: new Date().toISOString(), action: 'merged', detail: `Fusionada con ${incoming.id}.`, previousStatus: current.status, nextStatus: current.status,
    }].slice(-200),
  };
};
