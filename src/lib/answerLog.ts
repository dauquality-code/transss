import type { SolvedAnswerLogEntry } from '../types';

export const MAX_ANSWER_LOG_ENTRIES = 100;

export function appendAnswerLog(
  existing: SolvedAnswerLogEntry[],
  params: {
    answer: string;
    modelId: string;
    sourceLabel: string;
    imageCount: number;
    timestamp?: number;
  }
): SolvedAnswerLogEntry[] {
  const timestamp = params.timestamp ?? Date.now();
  const nextIndex =
    existing.length > 0
      ? Math.max(...existing.map((item) => item.index)) + 1
      : 1;

  const entry: SolvedAnswerLogEntry = {
    id: `ans-${timestamp}-${nextIndex}-${Math.random().toString(36).slice(2, 6)}`,
    index: nextIndex,
    timestamp,
    answer: params.answer.trim(),
    modelId: params.modelId,
    sourceLabel: params.sourceLabel,
    imageCount: params.imageCount,
  };

  return [entry, ...existing].slice(0, MAX_ANSWER_LOG_ENTRIES);
}

export function formatAnswerLogForOverlay(
  entries: SolvedAnswerLogEntry[]
): string {
  if (entries.length === 0) {
    return 'Chưa có log đáp án nào được lưu.';
  }
  return entries
    .map((entry) => {
      const time = new Date(entry.timestamp).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `#${entry.index} (${time}): ${entry.answer}`;
    })
    .join('\n');
}

export function parseStoredAnswerLog(raw: string | null): SolvedAnswerLogEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SolvedAnswerLogEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.index === 'number' &&
          typeof item.timestamp === 'number' &&
          typeof item.answer === 'string'
      )
      .slice(0, MAX_ANSWER_LOG_ENTRIES);
  } catch {
    return [];
  }
}
