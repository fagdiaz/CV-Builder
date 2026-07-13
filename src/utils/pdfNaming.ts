const filenamePart = (value: string) => value
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .replace(/\./g, '')
  .replace(/[^a-zA-Z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '');

export const primaryProfessionalTitle = (title: string) =>
  title.split('|')[0]?.trim() || 'CV Profesional';

export const buildPdfTitle = (name: string, title: string) =>
  `${name.trim() || 'CV Profesional'} - ${primaryProfessionalTitle(title)}`;

export const buildPdfFilename = (name: string, title: string) => {
  const safeName = filenamePart(name) || 'CV_Profesional';
  const safeTitle = filenamePart(primaryProfessionalTitle(title));
  return `${safeName}${safeTitle ? `_${safeTitle}` : ''}.pdf`;
};
