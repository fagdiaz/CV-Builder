export const readClipboardText = async () => {
  if (!navigator.clipboard?.readText) throw new Error('El navegador no permite leer el portapapeles. Pegá el texto manualmente.');
  try { return await navigator.clipboard.readText(); } catch { throw new Error('No se pudo leer el portapapeles. Pegá el texto manualmente.'); }
};

export const copyOpportunityText = async (value: string) => {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(value); return true; } catch { /* fallback explícito */ }
  }
  const textarea = document.createElement('textarea');
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  textarea.value = value; textarea.setAttribute('readonly', ''); textarea.style.position = 'fixed'; textarea.style.opacity = '0';
  document.body.appendChild(textarea); textarea.select();
  try { return document.execCommand('copy'); } finally { textarea.remove(); previous?.focus(); }
};

export const openExternalOpportunityUrl = (value: string) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const opened = window.open(url.href, '_blank', 'noopener,noreferrer');
    if (opened) opened.opener = null;
    return Boolean(opened);
  } catch { return false; }
};

export const buildMailtoPreview = (email: string, subject: string, body: string) => {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email.trim())) return '';
  return `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};
