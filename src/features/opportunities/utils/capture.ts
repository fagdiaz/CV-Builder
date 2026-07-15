import type { OpportunityImportBatch } from '../model/types';

export const CAPTURE_LIMITS = {
  files: 20,
  fileBytes: 1_000_000,
  textCharacters: 200_000,
  blocks: 100,
} as const;

export const stripUnsafeControls = (value: string) => Array.from(value)
  .filter((character) => {
    const code = character.charCodeAt(0);
    return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
  })
  .join('')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, '')
  .slice(0, CAPTURE_LIMITS.textCharacters);

export const splitCaptureBlocks = (text: string, delimiter = '---') => {
  const clean = stripUnsafeControls(text).trim();
  if (!clean) return [];
  const escaped = delimiter.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '---';
  return clean
    .split(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*(?:\\n|$)`, 'gu'))
    .map((block) => block.trim())
    .filter(Boolean)
    .slice(0, CAPTURE_LIMITS.blocks);
};

const csvRows = (text: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index += 1; }
      else quoted = !quoted;
    } else if (character === ',' && !quoted) { row.push(field); field = ''; }
    else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += character;
  }
  row.push(field);
  if (row.some(Boolean)) rows.push(row);
  return rows.slice(0, CAPTURE_LIMITS.blocks + 1);
};

const fromCsv = (text: string) => {
  const rows = csvRows(text);
  const headers = (rows.shift() ?? []).map((value) => value.trim().toLocaleLowerCase('es'));
  const indexOf = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const indexes = {
    text: indexOf('texto', 'text', 'publicacion', 'publication'),
    url: indexOf('url', 'enlace'),
    author: indexOf('autor', 'author', 'recruiter'),
    date: indexOf('fecha', 'date'),
    company: indexOf('empresa', 'company'),
    notes: indexOf('notas', 'notes'),
  };
  if (indexes.text < 0) throw new Error('El CSV debe incluir una columna texto o text.');
  return rows.map((row) => ({
    originalText: stripUnsafeControls(row[indexes.text] ?? '').trim(),
    sourceUrl: indexes.url >= 0 ? row[indexes.url]?.trim() ?? '' : '',
    authorName: indexes.author >= 0 ? row[indexes.author]?.trim() ?? '' : '',
    publishedAt: indexes.date >= 0 ? row[indexes.date]?.trim() ?? '' : '',
    company: indexes.company >= 0 ? row[indexes.company]?.trim() ?? '' : '',
    notes: indexes.notes >= 0 ? row[indexes.notes]?.trim() ?? '' : '',
  })).filter((item) => item.originalText || item.sourceUrl);
};

const fromEml = (text: string) => {
  if (/content-transfer-encoding:\s*base64/iu.test(text) || /content-disposition:\s*attachment/iu.test(text)) {
    throw new Error('Los EML con adjuntos o cuerpo Base64 no se procesan.');
  }
  const [headers = '', ...bodyParts] = text.replace(/\r\n/g, '\n').split('\n\n');
  const header = (name: string) => headers.match(new RegExp(`^${name}:\\s*(.+)$`, 'imu'))?.[1]?.trim() ?? '';
  const contentType = header('content-type');
  if (/text\/html/iu.test(contentType) && !/multipart\/alternative/iu.test(contentType)) {
    throw new Error('El EML debe contener un cuerpo de texto plano.');
  }
  const body = stripUnsafeControls(bodyParts.join('\n\n').replace(/<[^>]+>/gu, ' ')).trim();
  return [{
    originalText: [header('subject'), body].filter(Boolean).join('\n\n'),
    sourceUrl: body.match(/https:\/\/[^\s<>"']+/iu)?.[0] ?? '',
    authorName: header('from'),
    publishedAt: header('date'),
    company: '',
    notes: 'Importado desde correo de texto plano.',
  }];
};

export const parseOpportunityImport = (filename: string, content: string, delimiter = '---'): OpportunityImportBatch => {
  if (new TextEncoder().encode(content).byteLength > CAPTURE_LIMITS.fileBytes) throw new Error('El archivo supera 1 MB.');
  const extension = filename.toLocaleLowerCase('es').split('.').pop() ?? '';
  const capturedAt = new Date().toISOString();
  let items: OpportunityImportBatch['items'];
  if (extension === 'csv') items = fromCsv(content);
  else if (extension === 'eml') items = fromEml(content);
  else if (extension === 'json') {
    const parsed = JSON.parse(content) as unknown;
    const root = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    const source = Array.isArray(parsed) ? parsed : Array.isArray(root.items) ? root.items : [];
    items = source.slice(0, CAPTURE_LIMITS.blocks).map((item) => {
      const record = item && typeof item === 'object' && !Array.isArray(item) ? item as Record<string, unknown> : {};
      return {
        originalText: typeof record.originalText === 'string' ? stripUnsafeControls(record.originalText) : typeof record.text === 'string' ? stripUnsafeControls(record.text) : '',
        sourceUrl: typeof record.sourceUrl === 'string' ? record.sourceUrl : typeof record.url === 'string' ? record.url : '',
        authorName: typeof record.authorName === 'string' ? record.authorName : '',
        publishedAt: typeof record.publishedAt === 'string' ? record.publishedAt : '',
        company: typeof record.company === 'string' ? record.company : '',
        notes: typeof record.notes === 'string' ? stripUnsafeControls(record.notes) : '',
      };
    }).filter((item) => item.originalText || item.sourceUrl);
  } else if (extension === 'txt' || extension === 'md') {
    items = splitCaptureBlocks(content, delimiter).map((originalText) => ({ originalText, sourceUrl: '', authorName: '', publishedAt: '', company: '', notes: '' }));
  } else throw new Error('Formato no compatible. Usá TXT, MD, JSON, CSV o EML.');
  if (items.length === 0) throw new Error('El archivo no contiene publicaciones utilizables.');
  return { id: crypto.randomUUID(), filename: filename.slice(0, 160), capturedAt, items, warnings: [] };
};
