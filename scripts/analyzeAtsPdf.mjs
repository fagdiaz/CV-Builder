import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { resolvePopplerTool } from './popplerPaths.mjs';

const pdfArgument = process.argv[2];
const presetArgument = process.argv[3];

if (!pdfArgument) {
  console.error('Uso: npm run analyze:ats -- <archivo.pdf> [preset.json]');
  process.exit(1);
}

const pdfPath = path.resolve(pdfArgument);
if (!existsSync(pdfPath)) {
  console.error(`No existe el PDF para analizar: ${pdfPath}`);
  process.exit(1);
}

const normalize = (value) => value
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const pdfToTextPath = resolvePopplerTool('pdftotext', 'PDFTOTEXT_PATH');
const extractedText = execFileSync(pdfToTextPath, ['-layout', '-enc', 'UTF-8', pdfPath, '-'], {
  encoding: 'utf8',
});
const normalizedText = normalize(extractedText);

if (!normalizedText || /\uFFFD|Ãƒ.|Ã‚./u.test(extractedText)) {
  console.error('El texto extraído está vacío o contiene caracteres corruptos.');
  process.exitCode = 1;
}

if (presetArgument) {
  const presetPath = path.resolve(presetArgument);
  if (!existsSync(presetPath)) {
    console.error(`No existe el preset de validación: ${presetPath}`);
    process.exit(1);
  }
  const source = JSON.parse(readFileSync(presetPath, 'utf8'));
  const data = source?.data ?? source;
  const requiredTerms = new Set([
    data?.personalInfo?.name,
    data?.personalInfo?.title,
    ...(data?.projects ?? []).filter((item) => !item.hidden).map((item) => item.name),
    ...(data?.education ?? []).filter((item) => !item.hidden).flatMap((item) => [item.degree, item.institution]),
    ...(data?.experience ?? []).filter((item) => !item.hidden).flatMap((item) => [item.role, item.company]),
    ...(source?.ats?.requiredTerms ?? []),
  ].filter((term) => typeof term === 'string' && term.trim()));
  const forbiddenTerms = (source?.ats?.forbiddenTerms ?? [])
    .filter((term) => typeof term === 'string' && term.trim());

  const missing = Array.from(requiredTerms).filter((term) => !normalizedText.includes(normalize(term)));
  const forbidden = forbiddenTerms.filter((term) => normalizedText.includes(normalize(term)));
  console.table(Array.from(requiredTerms).map((term) => ({
    Texto: term,
    Extraído: missing.includes(term) ? 'No' : 'Sí',
  })));

  if (missing.length > 0) {
    console.error(`Falta texto ATS: ${missing.join(', ')}`);
    process.exitCode = 1;
  }
  if (forbidden.length > 0) {
    console.error(`Se encontró texto prohibido: ${forbidden.join(', ')}`);
    process.exitCode = 1;
  }
}

console.log(`PDF analizado: ${pdfPath}`);
console.log(`Caracteres extraídos: ${extractedText.length}`);
