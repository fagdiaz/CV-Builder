import type { OpportunityDateInfo } from '../model/types';

const DAY_MS = 86_400_000;

const validDate = (value: Date) => Number.isFinite(value.getTime());

const atCapturedTime = (captured: Date, daysAgo: number) => new Date(captured.getTime() - daysAgo * DAY_MS);

export const classifyRecency = (publishedAt: string, capturedAt: string, recentDays = 7) => {
  const published = new Date(publishedAt);
  const captured = new Date(capturedAt);
  if (!validDate(published) || !validDate(captured)) return 'unknown' as const;
  const days = Math.floor((captured.getTime() - published.getTime()) / DAY_MS);
  if (days < 0) return 'unknown' as const;
  return days <= recentDays ? 'recent' as const : 'old' as const;
};

export const parsePublishedDate = (
  original: string,
  capturedAt = new Date().toISOString(),
  recentDays = 7,
): OpportunityDateInfo => {
  const value = original.trim();
  const captured = new Date(capturedAt);
  if (!value || !validDate(captured)) {
    return { original: value, inferredAt: '', confidence: 'low', recency: 'unknown' };
  }

  const normalized = value.toLocaleLowerCase('es').replace(/\s+/g, ' ');
  let inferred: Date | undefined;
  let confidence: OpportunityDateInfo['confidence'] = 'medium';

  if (/^(hoy|today)$/u.test(normalized)) inferred = atCapturedTime(captured, 0);
  else if (/^(ayer|yesterday)$/u.test(normalized)) inferred = atCapturedTime(captured, 1);
  else {
    const hours = normalized.match(/(?:hace\s+)?(\d{1,3})\s*(?:horas?|hrs?|hours?)(?:\s+ago)?/u);
    const days = normalized.match(/(?:hace\s+)?(\d{1,3})\s*(?:d[ií]as?|days?)(?:\s+ago)?/u);
    if (hours) inferred = new Date(captured.getTime() - Number(hours[1]) * 3_600_000);
    else if (days) inferred = atCapturedTime(captured, Number(days[1]));
    else {
      const iso = normalized.match(/^(\d{4})-(\d{2})-(\d{2})(?:t.*)?$/u);
      const local = normalized.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/u);
      if (iso) {
        inferred = new Date(`${iso[1]}-${iso[2]}-${iso[3]}T12:00:00`);
        confidence = 'high';
      } else if (local) {
        inferred = new Date(Number(local[3]), Number(local[2]) - 1, Number(local[1]), 12);
        confidence = 'high';
      }
    }
  }

  if (!inferred || !validDate(inferred)) {
    return { original: value, inferredAt: '', confidence: 'low', recency: 'unknown' };
  }
  const inferredAt = inferred.toISOString();
  return { original: value, inferredAt, confidence, recency: classifyRecency(inferredAt, capturedAt, recentDays) };
};

export const describeRecency = (date: OpportunityDateInfo, capturedAt: string) => {
  if (date.recency === 'unknown') return 'Fecha pendiente de confirmar.';
  if (date.recency === 'old') return 'Publicación antigua.';
  const days = Math.max(0, Math.floor((new Date(capturedAt).getTime() - new Date(date.inferredAt).getTime()) / DAY_MS));
  return days === 0 ? 'Publicada hoy.' : `Publicada hace ${days} día${days === 1 ? '' : 's'}.`;
};
