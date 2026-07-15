import { safeLinkedInProfileUrl } from '../model/schema';

export type CopyResult = { ok: true; method: 'clipboard' | 'fallback' } | { ok: false; error: string };

const fallbackCopy = (text: string) => {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const selection = window.getSelection();
  const previousRanges = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange())
    : [];
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  try {
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } finally {
    textarea.remove();
    previousFocus?.focus({ preventScroll: true });
    if (selection) {
      selection.removeAllRanges();
      for (const range of previousRanges) selection.addRange(range);
    }
  }
};

export const copyLinkedInText = async (text: string): Promise<CopyResult> => {
  if (!text.trim()) return { ok: false, error: 'No hay texto para copiar.' };
  try {
    await navigator.clipboard.writeText(text);
    return { ok: true, method: 'clipboard' };
  } catch {
    try {
      return fallbackCopy(text)
        ? { ok: true, method: 'fallback' }
        : { ok: false, error: 'El navegador bloqueó el portapapeles.' };
    } catch {
      return { ok: false, error: 'No se pudo copiar. Seleccioná el texto manualmente.' };
    }
  }
};

export const openLinkedInProfile = (profileUrl: string) => {
  const safeUrl = safeLinkedInProfileUrl(profileUrl);
  if (!safeUrl) return { ok: false as const, error: 'Configurá una URL HTTPS válida de LinkedIn.' };
  const opened = window.open(safeUrl, '_blank', 'noopener,noreferrer');
  return opened
    ? { ok: true as const }
    : { ok: false as const, error: 'El navegador bloqueó la pestaña. Usá “Abrir mi perfil”.' };
};
