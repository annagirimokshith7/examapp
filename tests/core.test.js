import test from 'node:test';
import assert from 'node:assert/strict';
import { daysUntil, getDashboardData, scheduleReview, validateBackup } from '../public/js/core.js';

const now = new Date('2026-01-10T12:00:00.000Z');

test('daysUntil uses calendar days in UTC', () => {
  assert.equal(daysUntil('2026-01-15', now), 5);
  assert.equal(daysUntil('2026-01-10', now), 0);
  assert.equal(daysUntil('2026-01-09', now), -1);
});

test('again schedules a card in ten minutes and records a lapse', () => {
  const card = { id: 'card-1', interval: 5, ease: 2.5, repetitions: 4, lapses: 1 };
  const updated = scheduleReview(card, 'again', now);
  assert.equal(updated.due, '2026-01-10T12:10:00.000Z');
  assert.equal(updated.interval, 0);
  assert.equal(updated.repetitions, 0);
  assert.equal(updated.lapses, 2);
  assert.equal(updated.ease, 2.3);
});

test('good schedules increasing review intervals', () => {
  const first = scheduleReview({ interval: 0, ease: 2.5, repetitions: 0, lapses: 0 }, 'good', now);
  const second = scheduleReview(first, 'good', now);
  assert.equal(first.interval, 1);
  assert.equal(first.due, '2026-01-11T12:00:00.000Z');
  assert.equal(second.interval, 3);
  assert.equal(second.due, '2026-01-13T12:00:00.000Z');
});

test('hard and easy ratings adjust intervals and ease', () => {
  const card = { interval: 5, ease: 2.5, repetitions: 4, lapses: 1 };
  const hard = scheduleReview(card, 'hard', now);
  const easy = scheduleReview(card, 'easy', now);
  assert.equal(hard.interval, 6);
  assert.equal(hard.ease, 2.35);
  assert.equal(hard.due, '2026-01-16T12:00:00.000Z');
  assert.equal(easy.interval, 16.25);
  assert.equal(easy.ease, 2.65);
  assert.equal(easy.due, '2026-01-26T18:00:00.000Z');
});

test('dashboard summarizes upcoming exams, due cards, pending topics, and accuracy', () => {
  const data = {
    exams: [{ id: 'exam-2', examDate: '2026-02-01' }, { id: 'exam-1', examDate: '2026-01-20' }],
    topics: [{ status: 'mastered' }, { status: 'revision' }, { status: 'not-started' }],
    cards: [{ due: '2026-01-10T11:00:00.000Z' }, { due: '2026-01-11T11:00:00.000Z' }],
    attempts: [{ correct: true }, { correct: false }, { correct: true }]
  };
  const dashboard = getDashboardData(data, now);
  assert.deepEqual(dashboard.upcomingExams.map((exam) => exam.id), ['exam-1', 'exam-2']);
  assert.equal(dashboard.dueCards, 1);
  assert.equal(dashboard.pendingTopics, 2);
  assert.equal(dashboard.accuracy, 67);
});

test('backup validation accepts complete data and rejects missing collections', () => {
  const payload = {
    version: 1,
    data: Object.fromEntries(['exams', 'subjects', 'topics', 'notes', 'cards', 'questions', 'attempts'].map((name) => [name, []]))
  };
  assert.deepEqual(validateBackup(payload), payload.data);
  assert.throws(() => validateBackup({ version: 1, data: { exams: [] } }), /missing the subjects collection/);
  assert.throws(() => validateBackup(null), /Invalid ExamFlow backup file/);
  assert.throws(() => validateBackup({ version: 1, data: { ...payload.data, exams: [null] } }), /invalid exams record/);
});
