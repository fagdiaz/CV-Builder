import type { Opportunity, OpportunityApplicationPack, OpportunityWorkspace } from '../model/types';

export const neutralizeCsvFormula = (value: string) => /^[=+\-@]/u.test(value.trimStart()) ? `'${value}` : value;

const section = (title: string, body: string) => body ? `## ${title}\n\n${body}\n` : '';

export const buildOpportunityMarkdown = (opportunity: Opportunity, pack: OpportunityApplicationPack | null) => [
  `# ${opportunity.title || 'Oportunidad pendiente'}`,
  opportunity.company ? `**Empresa:** ${opportunity.company}` : '',
  opportunity.sourceUrl ? `**Fuente:** ${opportunity.sourceUrl}` : '',
  section('Publicación original', opportunity.originalText),
  section('Requisitos', opportunity.requirements.map((item) => `- [${item.kind}] ${item.text}`).join('\n')),
  section('Tecnologías', opportunity.technologies.map((item) => `- ${item.canonicalName}`).join('\n')),
  pack ? section('Coincidencias', pack.matches.map((item) => `- ${item.status}: ${item.requirement} - ${item.explanation}`).join('\n')) : '',
  pack ? section('Brechas', pack.gaps.map((item) => `- ${item}`).join('\n')) : '',
  pack ? pack.messages.map((message) => section(message.subject || message.kind, message.body)).join('\n') : '',
  pack ? section('Checklist', pack.checklist.map((item) => `- [${item.status === 'sent' ? 'x' : ' '}] ${item.label}`).join('\n')) : '',
].filter(Boolean).join('\n\n');

export const buildOpportunityText = (opportunity: Opportunity, pack: OpportunityApplicationPack | null) => buildOpportunityMarkdown(opportunity, pack)
  .replace(/^#+\s*/gmu, '').replace(/\*\*/gu, '').replace(/^- \[[ x]\] /gmu, '- ');

export const buildOpportunityBackup = (workspaces: OpportunityWorkspace[], compact = false) => JSON.stringify({
  version: 1,
  exportedAt: new Date().toISOString(),
  workspaces: compact ? workspaces.map((workspace) => ({ ...workspace, opportunities: workspace.opportunities.map((opportunity) => ({ ...opportunity, originalText: '', normalizedText: '' })) })) : workspaces,
}, null, compact ? 0 : 2);
