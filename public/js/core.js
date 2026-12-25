export const STORE_NAMES = ['exams', 'subjects', 'topics', 'notes', 'cards', 'questions', 'attempts'];
export const EXAM_CATEGORIES = ['APPSC', 'SSC', 'RRB', 'Banking', 'Other'];
export const EXAM_TEMPLATES = {
  APPSC: ['General Studies', 'Current Affairs', 'Optional Subject'],
  SSC: ['General Intelligence', 'General Awareness', 'Quantitative Aptitude', 'English'],
  RRB: ['Mathematics', 'General Awareness', 'Reasoning', 'General Science'],
  Banking: ['Quantitative Aptitude', 'Reasoning', 'English', 'General Awareness'],
  Other: ['General Studies']
};
export const TOPIC_STATUSES = ['not-started', 'in-progress', 'revision', 'mastered'];

export function createId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function daysUntil(dateString, now = new Date()) {
  const target = new Date(`${dateString}T00:00:00.000Z`);
  if (Number.isNaN(target.getTime())) {
    return Number.NaN;
  }
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target.getTime() - today) / 86_400_000);
}

export function scheduleReview(card, rating, now = new Date()) {
  const interval = Number(card.interval) || 0;
  const ease = Number(card.ease) || 2.5;
  const repetitions = Number(card.repetitions) || 0;
  const lapses = Number(card.lapses) || 0;
  let nextInterval;
  let nextEase = ease;
  let nextRepetitions = repetitions + 1;
  let nextLapses = lapses;
  let delayMs;

  if (rating === 'again') {
    nextInterval = 0;
    nextRepetitions = 0;
    nextLapses = lapses + 1;
    nextEase = Math.max(1.3, ease - 0.2);
    delayMs = 10 * 60_000;
  } else if (rating === 'hard') {
    nextInterval = interval === 0 ? 1 : Math.max(1, interval * 1.2);
    nextEase = Math.max(1.3, ease - 0.15);
  } else if (rating === 'good') {
    nextInterval = repetitions === 0 ? 1 : repetitions === 1 ? 3 : Math.max(1, interval * ease);
  } else if (rating === 'easy') {
    nextInterval = repetitions === 0 ? 4 : Math.max(4, interval * ease * 1.3);
    nextEase = ease + 0.15;
  } else {
    throw new Error(`Unknown review rating: ${rating}`);
  }

  if (rating !== 'again') {
    delayMs = nextInterval * 86_400_000;
  }

  return {
    ...card,
    due: new Date(now.getTime() + delayMs).toISOString(),
    interval: Number(nextInterval.toFixed(2)),
    ease: Number(nextEase.toFixed(2)),
    repetitions: nextRepetitions,
    lapses: nextLapses
  };
}

export function getDashboardData(data, now = new Date()) {
  const upcomingExams = data.exams
    .filter((exam) => typeof exam.examDate === 'string' && exam.examDate && daysUntil(exam.examDate, now) >= 0)
    .sort((a, b) => a.examDate.localeCompare(b.examDate))
    .slice(0, 3);
  const dueCards = data.cards.filter((card) => new Date(card.due).getTime() <= now.getTime()).length;
  const pendingTopics = data.topics.filter((topic) => topic.status !== 'mastered').length;
  const correctAttempts = data.attempts.filter((attempt) => attempt.correct).length;
  const accuracy = data.attempts.length ? Math.round((correctAttempts / data.attempts.length) * 100) : null;

  return { upcomingExams, dueCards, pendingTopics, accuracy };
}

export function validateBackup(payload) {
  if (!payload || payload.version !== 1 || !payload.data) {
    throw new Error('Invalid ExamFlow backup file.');
  }
  for (const storeName of STORE_NAMES) {
    const records = payload.data[storeName];
    if (!Array.isArray(records)) {
      throw new Error(`Backup is missing the ${storeName} collection.`);
    }
    if (records.some((record) => !record || typeof record !== 'object' || Array.isArray(record) || typeof record.id !== 'string' || !record.id)) {
      throw new Error(`Backup contains an invalid ${storeName} record.`);
    }
  }
  return payload.data;
}
