import type {
  LinkedInProfileChange,
  LinkedInProfileSnapshot,
  LinkedInSection,
  LinkedInWorkspace,
} from '../model/types';

export interface TextDiffToken {
  value: string;
  type: 'same' | 'added' | 'removed';
}

const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();

const changeId = (section: LinkedInSection, entityId: string, field: string, type: string) => (
  `${section}-${entityId || 'main'}-${field}-${type}`.replace(/[^a-z0-9_-]/gi, '-').toLowerCase()
);

const addTextChange = (
  changes: LinkedInProfileChange[],
  section: LinkedInSection,
  entityId: string,
  field: string,
  label: string,
  previousValue: string,
  nextValue: string,
  intentional = false,
) => {
  if (normalize(previousValue) === normalize(nextValue)) return;
  const type = !previousValue ? 'added' : !nextValue ? 'removed' : 'modified';
  changes.push({
    id: changeId(section, entityId, field, type),
    type,
    section,
    entityId,
    field,
    label,
    previousValue,
    nextValue,
    intentional,
  });
};

type EntityRecord = { id: string; intentionalDifference?: boolean } & Record<string, unknown>;

const stringifyField = (value: unknown) => {
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (value === null || value === undefined) return '';
  return String(value);
};

const compareEntities = (
  changes: LinkedInProfileChange[],
  section: LinkedInSection,
  current: EntityRecord[],
  draft: EntityRecord[],
  labelField: string,
  fields: string[],
) => {
  const currentMap = new Map(current.map((item) => [item.id, item]));
  const draftMap = new Map(draft.map((item) => [item.id, item]));

  for (const item of draft) {
    const previous = currentMap.get(item.id);
    const label = stringifyField(item[labelField]) || item.id;
    if (!previous) {
      changes.push({
        id: changeId(section, item.id, 'entity', 'added'),
        type: 'added',
        section,
        entityId: item.id,
        field: 'entity',
        label,
        previousValue: '',
        nextValue: fields.map((field) => stringifyField(item[field])).filter(Boolean).join('\n'),
        intentional: Boolean(item.intentionalDifference),
      });
      continue;
    }
    for (const field of fields) {
      addTextChange(
        changes,
        section,
        item.id,
        field,
        `${label}: ${field}`,
        stringifyField(previous[field]),
        stringifyField(item[field]),
        Boolean(item.intentionalDifference),
      );
    }
  }

  for (const item of current) {
    if (draftMap.has(item.id)) continue;
    changes.push({
      id: changeId(section, item.id, 'entity', 'removed'),
      type: 'removed',
      section,
      entityId: item.id,
      field: 'entity',
      label: stringifyField(item[labelField]) || item.id,
      previousValue: fields.map((field) => stringifyField(item[field])).filter(Boolean).join('\n'),
      nextValue: '',
      intentional: Boolean(item.intentionalDifference),
    });
  }

  const currentOrder = current.map((item) => item.id).filter((id) => draftMap.has(id));
  const draftOrder = draft.map((item) => item.id).filter((id) => currentMap.has(id));
  if (currentOrder.join('|') !== draftOrder.join('|')) {
    changes.push({
      id: changeId(section, 'all', 'order', 'reordered'),
      type: 'reordered',
      section,
      entityId: '',
      field: 'order',
      label: `Orden de ${section}`,
      previousValue: currentOrder.join(', '),
      nextValue: draftOrder.join(', '),
      intentional: false,
    });
  }
};

export const compareLinkedInProfiles = (
  current: LinkedInProfileSnapshot,
  draft: LinkedInProfileSnapshot,
): LinkedInProfileChange[] => {
  const changes: LinkedInProfileChange[] = [];
  addTextChange(changes, 'headline', '', 'name', 'Nombre', current.name, draft.name);
  addTextChange(changes, 'headline', '', 'location', 'Ubicación', current.location, draft.location);
  addTextChange(changes, 'headline', '', 'profileUrl', 'URL de perfil', current.profileUrl, draft.profileUrl);
  addTextChange(changes, 'headline', '', 'text', 'Titular', current.headline.text, draft.headline.text);
  addTextChange(changes, 'about', '', 'text', 'Acerca de', current.about.text, draft.about.text);
  addTextChange(changes, 'about', '', 'shortText', 'Acerca de breve', current.about.shortText, draft.about.shortText);

  compareEntities(
    changes, 'experience', current.experience as unknown as EntityRecord[], draft.experience as unknown as EntityRecord[], 'title',
    ['title', 'company', 'employmentType', 'location', 'startDate', 'endDate', 'current', 'description', 'proposedDescription'],
  );
  compareEntities(
    changes, 'education', current.education as unknown as EntityRecord[], draft.education as unknown as EntityRecord[], 'degree',
    ['institution', 'degree', 'fieldOfStudy', 'startDate', 'endDate', 'status', 'description', 'capstoneProject', 'activities'],
  );
  compareEntities(
    changes, 'projects', current.projects as unknown as EntityRecord[], draft.projects as unknown as EntityRecord[], 'name',
    ['name', 'status', 'role', 'context', 'shortDescription', 'description', 'technologies', 'responsibilities', 'results', 'url', 'date', 'kind'],
  );
  compareEntities(
    changes, 'skills', current.skills as unknown as EntityRecord[], draft.skills as unknown as EntityRecord[], 'name',
    ['name', 'category', 'priority', 'declaredLevel', 'origin', 'visible'],
  );
  compareEntities(
    changes, 'featured', current.featured as unknown as EntityRecord[], draft.featured as unknown as EntityRecord[], 'title',
    ['title', 'description', 'url', 'type', 'order', 'status'],
  );
  compareEntities(
    changes, 'posts', current.posts as unknown as EntityRecord[], draft.posts as unknown as EntityRecord[], 'internalTitle',
    ['type', 'internalTitle', 'body', 'objective', 'audience', 'relatedProjectId', 'status', 'plannedAt'],
  );
  addTextChange(
    changes, 'skills', '', 'languages', 'Idiomas', current.languages.join(', '), draft.languages.join(', '),
  );
  return changes;
};

export const compareLinkedInWorkspaces = (previous: LinkedInWorkspace, next: LinkedInWorkspace) => (
  compareLinkedInProfiles(previous.draft, next.draft)
);

export const diffWords = (previousValue: string, nextValue: string): TextDiffToken[] => {
  const previous = previousValue.split(/(\s+)/).filter(Boolean).slice(0, 400);
  const next = nextValue.split(/(\s+)/).filter(Boolean).slice(0, 400);
  const rows = previous.length + 1;
  const columns = next.length + 1;
  const matrix = Array.from({ length: rows }, () => new Uint16Array(columns));

  for (let row = previous.length - 1; row >= 0; row -= 1) {
    for (let column = next.length - 1; column >= 0; column -= 1) {
      matrix[row][column] = previous[row] === next[column]
        ? matrix[row + 1][column + 1] + 1
        : Math.max(matrix[row + 1][column], matrix[row][column + 1]);
    }
  }

  const tokens: TextDiffToken[] = [];
  let row = 0;
  let column = 0;
  while (row < previous.length || column < next.length) {
    if (row < previous.length && column < next.length && previous[row] === next[column]) {
      tokens.push({ value: previous[row], type: 'same' });
      row += 1;
      column += 1;
    } else if (column < next.length && (row === previous.length || matrix[row][column + 1] >= matrix[row + 1][column])) {
      tokens.push({ value: next[column], type: 'added' });
      column += 1;
    } else {
      tokens.push({ value: previous[row], type: 'removed' });
      row += 1;
    }
  }
  return tokens;
};
