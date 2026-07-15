import type { LinkedInAlignmentFinding, LinkedInWorkspace } from '../model/types';
import { sanitizeLinkedInWorkspace } from '../model/schema';
import { compareLinkedInProfiles } from './diff';

const line = (value: string) => value.trim();
const markdownText = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const bulletList = (items: string[]) => items.filter(Boolean).map((item) => `- ${markdownText(line(item))}`).join('\n');

export const workspaceFilename = (workspace: LinkedInWorkspace, extension: string) => (
  `${workspace.id || 'linkedin-workspace'}.${extension.toLowerCase().replace(/[^a-z0-9]/g, '') || 'txt'}`
);

export const buildLinkedInBackup = (workspaces: LinkedInWorkspace[]) => JSON.stringify({
  version: 1,
  exportedAt: new Date().toISOString(),
  workspaces: workspaces.map((workspace) => sanitizeLinkedInWorkspace(workspace)),
}, null, 2);

export const buildCompactLinkedInBackup = (workspaces: LinkedInWorkspace[]) => buildLinkedInBackup(
  workspaces.map((workspace) => ({ ...workspace, history: [] })),
);

export const buildLinkedInMarkdown = (
  workspace: LinkedInWorkspace,
  findings: LinkedInAlignmentFinding[],
) => {
  const profile = workspace.draft;
  const changes = compareLinkedInProfiles(workspace.current, workspace.draft);
  return [
    '# Titular',
    markdownText(profile.headline.text),
    '',
    '# Acerca de',
    markdownText(profile.about.text),
    '',
    '# Experiencia',
    ...profile.experience.flatMap((item) => [
      `## ${markdownText(item.title)}${item.company ? ` - ${markdownText(item.company)}` : ''}`,
      markdownText([item.startDate, item.endDate].filter(Boolean).join(' - ')),
      markdownText(item.proposedDescription || item.description),
      '',
    ]),
    '# Formación',
    ...profile.education.flatMap((item) => [
      `## ${markdownText(item.degree)}${item.institution ? ` - ${markdownText(item.institution)}` : ''}`,
      `Estado: ${item.status}`,
      markdownText(item.description),
      '',
    ]),
    '# Proyectos',
    ...[...profile.projects].sort((a, b) => a.order - b.order).flatMap((item) => [
      `## ${markdownText(item.name)}`,
      markdownText(item.shortDescription),
      markdownText(item.description),
      item.technologies.length ? `Tecnologías: ${markdownText(item.technologies.join(', '))}` : '',
      markdownText(item.url),
      '',
    ]),
    '# Aptitudes',
    bulletList(profile.skills.filter((item) => item.visible).sort((a, b) => a.priority - b.priority).map((item) => item.name)),
    '',
    '# Destacados',
    ...[...profile.featured].sort((a, b) => a.order - b.order).flatMap((item) => [
      `## ${markdownText(item.title)}`,
      markdownText(item.description),
      markdownText(item.url),
      '',
    ]),
    '# Borradores de publicaciones',
    ...profile.posts.filter((item) => item.status !== 'archived').flatMap((item) => [
      `## ${markdownText(item.internalTitle)}`,
      markdownText(item.body),
      '',
    ]),
    '# Diferencias detectadas',
    bulletList(changes.map((item) => `${item.type}: ${item.label}`)),
    '',
    '# Checklist de actualización',
    ...workspace.steps.map((step) => (
      `- [${step.status === 'applied' ? 'x' : ' '}] ${markdownText(step.label).replace(/\|/g, '/')} | ${step.status}${step.notes ? ` | ${markdownText(step.notes).replace(/\|/g, '/')}` : ''}`
    )),
    '',
    '# Reporte de alineación',
    bulletList(findings.map((item) => `${item.severity.toUpperCase()} | ${item.section} | ${item.description} | ${item.recommendation}`)),
    '',
  ].filter((entry, index, all) => entry !== '' || all[index - 1] !== '').join('\n').trim() + '\n';
};

export const buildLinkedInPlainText = (workspace: LinkedInWorkspace) => {
  const profile = workspace.draft;
  return [
    'TITULAR', profile.headline.text,
    '', 'ACERCA DE', profile.about.text,
    '', 'EXPERIENCIA',
    ...profile.experience.flatMap((item) => [
      `${item.title}${item.company ? ` | ${item.company}` : ''}`,
      item.proposedDescription || item.description,
      '',
    ]),
    'FORMACIÓN',
    ...profile.education.flatMap((item) => [`${item.degree} | ${item.institution}`, item.description, '']),
    'PROYECTOS',
    ...profile.projects.flatMap((item) => [item.name, item.description, item.url, '']),
    'APTITUDES',
    profile.skills.filter((item) => item.visible).map((item) => item.name).join(', '),
  ].join('\n').trim() + '\n';
};

export const buildLinkedInChecklist = (workspace: LinkedInWorkspace) => [
  'Sección | Estado | Acción | Fecha | Nota',
  '--- | --- | --- | --- | ---',
  ...workspace.steps.map((step) => [
    step.section,
    step.status,
    step.label.replace(/\|/g, '/'),
    step.appliedAt || step.lastCopiedAt || step.skippedAt || '',
    step.notes.replace(/\|/g, '/').replace(/\r?\n/g, ' '),
  ].join(' | ')),
].join('\n') + '\n';
