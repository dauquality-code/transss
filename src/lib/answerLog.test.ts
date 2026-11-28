import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendAnswerLog,
  formatAnswerLogForOverlay,
  MAX_ANSWER_LOG_ENTRIES,
  parseStoredAnswerLog,
} from './answerLog';
import type { SolvedAnswerLogEntry } from '../types';

test('appendAnswerLog increments index, prepends newest entry, and caps length', () => {
  let log: SolvedAnswerLogEntry[] = [];
  log = appendAnswerLog(log, {
    answer: 'B',
    modelId: 'gemini-4-hydrogen',
    sourceLabel: 'Toán học 12 · Câu 12',
    imageCount: 1,
    timestamp: 1_700_000_000_000,
  });
  log = appendAnswerLog(log, {
    answer: 'C',
    modelId: 'gemini-3.1-flash-lite',
    sourceLabel: 'Vật lý 12 · Câu 7',
    imageCount: 2,
    timestamp: 1_700_000_060_000,
  });

  assert.equal(log.length, 2);
  assert.equal(log[0].index, 2);
  assert.equal(log[0].answer, 'C');
  assert.equal(log[1].index, 1);
  assert.equal(log[1].answer, 'B');

  for (let i = 0; i < MAX_ANSWER_LOG_ENTRIES + 10; i++) {
    log = appendAnswerLog(log, {
      answer: 'A',
      modelId: 'gemini-4-hydrogen',
      sourceLabel: `Slide ${i}`,
      imageCount: 1,
      timestamp: 1_700_000_100_000 + i * 1000,
    });
  }
  assert.equal(log.length, MAX_ANSWER_LOG_ENTRIES);
});

test('formatAnswerLogForOverlay handles empty and populated logs cleanly', () => {
  assert.equal(
    formatAnswerLogForOverlay([]),
    'Chưa có log đáp án nào được lưu.'
  );

  const formatted = formatAnswerLogForOverlay([
    {
      id: 'a2',
      index: 2,
      timestamp: 1_700_000_060_000,
      answer: 'C',
      modelId: 'gemini-4-hydrogen',
      sourceLabel: 'Vật lý 12',
      imageCount: 1,
    },
    {
      id: 'a1',
      index: 1,
      timestamp: 1_700_000_000_000,
      answer: 'B',
      modelId: 'gemini-4-hydrogen',
      sourceLabel: 'Toán học 12',
      imageCount: 1,
    },
  ]);

  assert.ok(formatted.includes('#2 ('));
  assert.ok(formatted.includes('): C'));
  assert.ok(formatted.includes('#1 ('));
  assert.ok(formatted.includes('): B'));
});

test('parseStoredAnswerLog safely handles corrupt JSON and valid payloads', () => {
  assert.deepEqual(parseStoredAnswerLog('not-json'), []);
  assert.deepEqual(parseStoredAnswerLog(null), []);

  const valid = parseStoredAnswerLog(
    JSON.stringify([
      {
        id: 'a1',
        index: 1,
        timestamp: 1_700_000_000_000,
        answer: 'D',
        modelId: 'gemini-4-hydrogen',
        sourceLabel: 'Tiếng Anh',
        imageCount: 1,
      },
      { bad: true },
    ])
  );
  assert.equal(valid.length, 1);
  assert.equal(valid[0].answer, 'D');
});
