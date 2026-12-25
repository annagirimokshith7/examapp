import {
  EXAM_CATEGORIES,
  EXAM_TEMPLATES,
  STORE_NAMES,
  TOPIC_STATUSES,
  createId,
  daysUntil,
  getDashboardData,
  scheduleReview
} from './core.js';
import { deleteItem, exportData, getAll, importData, putItem } from './db.js';

const state = Object.fromEntries(STORE_NAMES.map((name) => [name, []]));
const app = document.querySelector('#app');
const statusElement = document.querySelector('#status');
const statusLabels = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  revision: 'Revision',
  mastered: 'Mastered'
};
let reviewCardId = null;
let answerVisible = false;
let statusTimer;

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
}

function formatDate(value) {
  if (!value) return '';
  const stringValue = String(value);
  const date = new Date(stringValue.includes('T') ? stringValue : `${stringValue}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return stringValue;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function examName(id) {
  return state.exams.find((exam) => exam.id === id)?.name || 'Unknown exam';
}

function examOptions(selected = '') {
  return `<option value="">Select exam</option>${state.exams.map((exam) => `<option value="${escapeHtml(exam.id)}" ${exam.id === selected ? 'selected' : ''}>${escapeHtml(exam.name)} (${escapeHtml(exam.category)})</option>`).join('')}`;
}

function categoryOptions(selected = '') {
  return `<option value="">Select category</option>${EXAM_CATEGORIES.map((category) => `<option value="${escapeHtml(category)}" ${category === selected ? 'selected' : ''}>${escapeHtml(category)}</option>`).join('')}`;
}

function statusOptions(selected) {
  return TOPIC_STATUSES.map((status) => `<option value="${escapeHtml(status)}" ${status === selected ? 'selected' : ''}>${escapeHtml(statusLabels[status])}</option>`).join('');
}

function getDueCards() {
  const now = Date.now();
  return state.cards
    .filter((card) => new Date(card.due).getTime() <= now)
    .sort((a, b) => new Date(a.due) - new Date(b.due));
}

function getExamSubjects(examId) {
  return state.subjects.filter((subject) => subject.examId === examId);
}

function getSubjectTopics(subjectId) {
  return state.topics.filter((topic) => topic.subjectId === subjectId);
}

function getQuestionAttempts(questionId) {
  return state.attempts.filter((attempt) => attempt.questionId === questionId);
}

function daysLabel(days) {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `${days} days`;
}

function renderDashboard() {
  const summary = getDashboardData(state);
  const upcoming = summary.upcomingExams.length
    ? `<ul class="topic-list">${summary.upcomingExams.map((exam) => `<li><a href="#exams">${escapeHtml(exam.name)}</a><span class="muted">${escapeHtml(formatDate(exam.examDate))} · ${daysLabel(daysUntil(exam.examDate))}</span></li>`).join('')}</ul>`
    : '<p class="empty">No upcoming exams. Add one from the Exams tab.</p>';
  const recentAttempts = [...state.attempts]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5);
  const recent = recentAttempts.length
    ? `<ul class="topic-list">${recentAttempts.map((attempt) => {
      const question = state.questions.find((item) => item.id === attempt.questionId);
      return `<li><span>${escapeHtml(question?.prompt || 'Deleted question')}</span><strong>${attempt.correct ? 'Correct' : 'Review'}</strong></li>`;
    }).join('')}</ul>`
    : '<p class="empty">No PYQ attempts yet.</p>';

  return `<section class="hero"><div><p class="eyebrow">Local-first study workspace</p><h1>What should you study today?</h1><p>Review due cards, track syllabus progress, and prepare for every exam from one place.</p></div><a class="button" href="#practice">Start review</a></section><div class="stats"><div class="stat"><strong>${summary.dueCards}</strong><span>Cards due</span></div><div class="stat"><strong>${summary.pendingTopics}</strong><span>Topics pending</span></div><div class="stat"><strong>${summary.accuracy === null ? '—' : `${summary.accuracy}%`}</strong><span>PYQ accuracy</span></div></div><div class="grid"><section class="panel"><h2>Upcoming exams</h2>${upcoming}</section><section class="panel"><h2>Recent practice</h2>${recent}</section></div><section class="panel"><h2>Quick actions</h2><div class="button-row"><a class="button secondary" href="#exams">Manage syllabus</a><a class="button secondary" href="#library">Add a note</a><a class="button secondary" href="#practice">Practice PYQs</a></div></section>`;
}

function renderExams() {
  const examCards = state.exams.map((exam) => {
    const subjects = getExamSubjects(exam.id);
    const subjectCards = subjects.map((subject) => {
      const topics = getSubjectTopics(subject.id);
      const topicItems = topics.map((topic) => `<li><span>${escapeHtml(topic.name)}</span><select data-action="topic-status" data-id="${escapeHtml(topic.id)}" aria-label="Status for ${escapeHtml(topic.name)}">${statusOptions(topic.status)}</select></li>`).join('');
      return `<div class="subject"><h3>${escapeHtml(subject.name)}</h3>${topics.length ? `<ul class="topic-list">${topicItems}</ul>` : '<p class="muted">No topics yet.</p>'}<form class="inline-form" data-form="add-topic" data-subject-id="${escapeHtml(subject.id)}"><input name="name" placeholder="Add topic" required><button class="button secondary small" type="submit">Add</button></form></div>`;
    }).join('');
    return `<article class="panel exam-card"><div class="card-header"><div><h2>${escapeHtml(exam.name)}</h2><p class="muted">${escapeHtml(exam.category)} · ${escapeHtml(formatDate(exam.examDate))}</p></div><button type="button" class="button danger small" data-action="delete-exam" data-id="${escapeHtml(exam.id)}">Delete</button></div>${subjectCards || '<p class="empty">No subjects yet.</p>'}<form class="inline-form" data-form="add-subject" data-exam-id="${escapeHtml(exam.id)}"><input name="name" placeholder="Add subject" required><button class="button secondary small" type="submit">Add subject</button></form></article>`;
  }).join('');

  return `<section><div class="section-heading"><h1>Exams & syllabus</h1><p>Create exam profiles and track subjects and topics.</p></div><form class="panel form-grid" data-form="add-exam"><label>Exam name<input name="name" required maxlength="120"></label><label>Category<select name="category" required>${categoryOptions()}</select></label><label>Exam date<input type="date" name="examDate" required></label><label class="checkbox full"><input type="checkbox" name="starterSubjects" checked> Add starter subjects for this category</label><button class="button" type="submit">Add exam</button></form>${examCards ? `<div class="exam-list">${examCards}</div>` : '<p class="empty">No exams yet. Add your first exam above.</p>'}</section>`;
}

function renderLibrary() {
  const notes = [...state.notes].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const noteItems = notes.map((note) => `<article class="note"><div class="card-header"><div><h3>${escapeHtml(note.title)}</h3><p class="muted">${escapeHtml(examName(note.examId))}${note.source ? ` · ${escapeHtml(note.source)}` : ''}</p></div><button type="button" class="button danger small" data-action="delete-note" data-id="${escapeHtml(note.id)}">Delete</button></div><div class="note-content">${escapeHtml(note.content)}</div></article>`).join('');

  return `<section><div class="section-heading"><h1>Study library</h1><p>Keep notes, one-liners, and source references together.</p></div><form class="panel form-grid" data-form="add-note"><label>Exam<select name="examId" required>${examOptions()}</select></label><label>Title<input name="title" required maxlength="160"></label><label class="full">Content<textarea name="content" required></textarea></label><label class="full">Source<input name="source" placeholder="PDF page, URL, or book reference"></label><button class="button" type="submit">Add note</button></form>${noteItems ? `<div class="note-list">${noteItems}</div>` : '<p class="empty">No notes yet. Add your first note above.</p>'}</section>`;
}

function renderPractice() {
  const dueCards = getDueCards();
  const activeCard = dueCards.find((card) => card.id === reviewCardId) || dueCards[0];
  let reviewContent = '<p class="empty">No cards due. Add a flashcard or come back later.</p>';
  if (activeCard) {
    const showBack = answerVisible && reviewCardId === activeCard.id;
    reviewContent = `<p class="muted">${escapeHtml(examName(activeCard.examId))}</p><div class="card-front">${escapeHtml(activeCard.front)}</div>${showBack ? `<div class="card-back">${escapeHtml(activeCard.back)}</div><div class="button-row">${['again', 'hard', 'good', 'easy'].map((rating) => `<button type="button" class="button ${rating === 'good' ? '' : 'secondary'} small" data-action="rate" data-id="${escapeHtml(activeCard.id)}" data-rating="${rating}">${rating[0].toUpperCase()}${rating.slice(1)}</button>`).join('')}</div>` : `<button type="button" class="button" data-action="show-answer" data-id="${escapeHtml(activeCard.id)}">Show answer</button>`}`;
  }

  const allCards = [...state.cards]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((card) => `<article class="note"><div class="card-header"><div><h3>${escapeHtml(card.front)}</h3><p class="muted">${escapeHtml(examName(card.examId))} · Due ${formatDateTime(card.due)}</p></div><button type="button" class="button danger small" data-action="delete-card" data-id="${escapeHtml(card.id)}">Delete</button></div><div class="note-content">${escapeHtml(card.back)}</div></article>`).join('');
  const questions = [...state.questions]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((question) => {
      const attempts = getQuestionAttempts(question.id);
      const correct = attempts.filter((attempt) => attempt.correct).length;
      const accuracy = attempts.length ? Math.round((correct / attempts.length) * 100) : 0;
      return `<article class="question"><div class="card-header"><div><h3>${escapeHtml(question.prompt)}</h3><p class="muted">${escapeHtml(examName(question.examId))}${question.source ? ` · ${escapeHtml(question.source)}` : ''}</p></div><button type="button" class="button danger small" data-action="delete-question" data-id="${escapeHtml(question.id)}">Delete</button></div><p><strong>Answer:</strong> ${escapeHtml(question.answer)}</p><p class="muted">${attempts.length} attempts · ${accuracy}% correct</p><div class="button-row"><button type="button" class="button secondary small" data-action="log-attempt" data-id="${escapeHtml(question.id)}" data-correct="true">Correct</button><button type="button" class="button secondary small" data-action="log-attempt" data-id="${escapeHtml(question.id)}" data-correct="false">Incorrect</button></div></article>`;
    }).join('');

  return `<section><div class="section-heading"><h1>Practice</h1><p>Review flashcards and log previous-year question attempts.</p></div><div class="grid"><section class="panel"><h2>Flashcard review</h2>${reviewContent}</section><section class="panel"><h2>Add flashcard</h2><form class="form-grid" data-form="add-card"><label>Exam<select name="examId" required>${examOptions()}</select></label><label class="full">Front<textarea name="front" required></textarea></label><label class="full">Back<textarea name="back" required></textarea></label><button class="button" type="submit">Add card</button></form></section></div><section class="panel"><h2>Previous-year questions</h2><form class="form-grid" data-form="add-question"><label>Exam<select name="examId" required>${examOptions()}</select></label><label class="full">Question<textarea name="prompt" required></textarea></label><label class="full">Answer<textarea name="answer" required></textarea></label><label class="full">Source<input name="source" placeholder="Exam, year, or page"></label><button class="button" type="submit">Add question</button></form>${questions ? `<div class="question-list">${questions}</div>` : '<p class="empty">No questions yet.</p>'}</section><section class="panel"><h2>Your flashcards</h2>${allCards ? `<div class="note-list">${allCards}</div>` : '<p class="empty">No flashcards yet.</p>'}</section></section>`;
}

function renderBackup() {
  return `<section><div class="section-heading"><h1>Backup & data</h1><p>Your data is stored locally in this browser.</p></div><div class="grid"><section class="panel"><h2>Export data</h2><p class="muted">Download a JSON backup of exams, notes, cards, questions, and attempts.</p><button type="button" class="button" data-action="export">Download backup</button></section><section class="panel"><h2>Import data</h2><p class="muted">Importing a backup replaces all current data on this device.</p><form data-form="import-backup"><label>Backup file<input type="file" name="backup" accept="application/json,.json" required></label><button class="button" type="submit">Import backup</button></form></section></div></section>`;
}

function render() {
  const route = location.hash.replace('#', '') || 'dashboard';
  const routes = ['dashboard', 'exams', 'library', 'practice', 'backup'];
  const activeRoute = routes.includes(route) ? route : 'dashboard';
  document.querySelectorAll('[data-nav]').forEach((link) => link.classList.toggle('active', link.dataset.nav === activeRoute));
  if (activeRoute === 'exams') app.innerHTML = renderExams();
  else if (activeRoute === 'library') app.innerHTML = renderLibrary();
  else if (activeRoute === 'practice') app.innerHTML = renderPractice();
  else if (activeRoute === 'backup') app.innerHTML = renderBackup();
  else app.innerHTML = renderDashboard();
}

async function loadData() {
  const entries = await Promise.all(STORE_NAMES.map(async (name) => [name, await getAll(name)]));
  for (const [name, records] of entries) state[name] = records;
}

async function refresh() {
  await loadData();
  render();
}

function showStatus(message, isError = false) {
  clearTimeout(statusTimer);
  statusElement.textContent = message;
  statusElement.classList.toggle('error', isError);
  statusTimer = setTimeout(() => {
    statusElement.textContent = '';
  }, 4000);
}

async function deleteExam(examId) {
  const subjectIds = state.subjects.filter((subject) => subject.examId === examId).map((subject) => subject.id);
  const topicIds = state.topics.filter((topic) => subjectIds.includes(topic.subjectId)).map((topic) => topic.id);
  const questionIds = state.questions.filter((question) => question.examId === examId).map((question) => question.id);
  const attemptIds = state.attempts.filter((attempt) => questionIds.includes(attempt.questionId)).map((attempt) => attempt.id);
  await Promise.all([
    deleteItem('exams', examId),
    ...subjectIds.map((id) => deleteItem('subjects', id)),
    ...topicIds.map((id) => deleteItem('topics', id)),
    ...state.notes.filter((note) => note.examId === examId).map((note) => deleteItem('notes', note.id)),
    ...state.cards.filter((card) => card.examId === examId).map((card) => deleteItem('cards', card.id)),
    ...questionIds.map((id) => deleteItem('questions', id)),
    ...attemptIds.map((id) => deleteItem('attempts', id))
  ]);
}

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.dataset.form) return;
  event.preventDefault();
  const formData = new FormData(form);
  try {
    if (form.dataset.form === 'add-exam') {
      const name = String(formData.get('name') || '').trim();
      const category = String(formData.get('category') || '');
      const examDate = String(formData.get('examDate') || '');
      if (!name || !EXAM_CATEGORIES.includes(category) || !examDate) throw new Error('Complete all exam fields.');
      const exam = { id: createId(), name, category, examDate, createdAt: new Date().toISOString() };
      await putItem('exams', exam);
      if (formData.get('starterSubjects') === 'on') {
        await Promise.all((EXAM_TEMPLATES[category] || []).map((subjectName) => putItem('subjects', {
          id: createId(), examId: exam.id, name: subjectName, createdAt: exam.createdAt
        })));
      }
      await refresh();
      showStatus('Exam added.');
    } else if (form.dataset.form === 'add-subject') {
      const name = String(formData.get('name') || '').trim();
      if (!form.dataset.examId || !name) throw new Error('Enter a subject name.');
      await putItem('subjects', { id: createId(), examId: form.dataset.examId, name, createdAt: new Date().toISOString() });
      await refresh();
      showStatus('Subject added.');
    } else if (form.dataset.form === 'add-topic') {
      const name = String(formData.get('name') || '').trim();
      if (!form.dataset.subjectId || !name) throw new Error('Enter a topic name.');
      await putItem('topics', { id: createId(), subjectId: form.dataset.subjectId, name, status: 'not-started', createdAt: new Date().toISOString() });
      await refresh();
      showStatus('Topic added.');
    } else if (form.dataset.form === 'add-note') {
      const examId = String(formData.get('examId') || '');
      const title = String(formData.get('title') || '').trim();
      const content = String(formData.get('content') || '').trim();
      const source = String(formData.get('source') || '').trim();
      if (!examId || !title || !content) throw new Error('Exam, title, and content are required.');
      const now = new Date().toISOString();
      await putItem('notes', { id: createId(), examId, title, content, source, createdAt: now, updatedAt: now });
      await refresh();
      showStatus('Note added.');
    } else if (form.dataset.form === 'add-card') {
      const examId = String(formData.get('examId') || '');
      const front = String(formData.get('front') || '').trim();
      const back = String(formData.get('back') || '').trim();
      if (!examId || !front || !back) throw new Error('Exam, front, and back are required.');
      await putItem('cards', { id: createId(), examId, front, back, due: new Date().toISOString(), interval: 0, ease: 2.5, repetitions: 0, lapses: 0, createdAt: new Date().toISOString() });
      await refresh();
      showStatus('Flashcard added.');
    } else if (form.dataset.form === 'add-question') {
      const examId = String(formData.get('examId') || '');
      const prompt = String(formData.get('prompt') || '').trim();
      const answer = String(formData.get('answer') || '').trim();
      const source = String(formData.get('source') || '').trim();
      if (!examId || !prompt || !answer) throw new Error('Exam, question, and answer are required.');
      await putItem('questions', { id: createId(), examId, prompt, answer, source, createdAt: new Date().toISOString() });
      await refresh();
      showStatus('Question added.');
    } else if (form.dataset.form === 'import-backup') {
      const file = formData.get('backup');
      if (!file || !file.size) throw new Error('Choose a backup file.');
      let payload;
      try {
        payload = JSON.parse(await file.text());
      } catch {
        throw new Error('The backup file is not valid JSON.');
      }
      if (!window.confirm('Importing will replace all current data. Continue?')) return;
      await importData(payload);
      reviewCardId = null;
      answerVisible = false;
      await refresh();
      showStatus('Backup imported.');
    }
  } catch (error) {
    showStatus(error.message || 'Something went wrong.', true);
  }
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest?.('button[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;
  try {
    if (action === 'show-answer') {
      reviewCardId = id;
      answerVisible = true;
      render();
    } else if (action === 'rate') {
      const card = state.cards.find((item) => item.id === id);
      if (!card) return;
      const updated = scheduleReview(card, button.dataset.rating);
      await putItem('cards', updated);
      reviewCardId = null;
      answerVisible = false;
      await refresh();
      showStatus('Review saved.');
    } else if (action === 'log-attempt') {
      await putItem('attempts', { id: createId(), questionId: id, correct: button.dataset.correct === 'true', createdAt: new Date().toISOString() });
      await refresh();
      showStatus('Attempt saved.');
    } else if (action === 'export') {
      const payload = await exportData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `examflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      showStatus('Backup downloaded.');
    } else if (action === 'delete-note') {
      if (!window.confirm('Delete this note?')) return;
      await deleteItem('notes', id);
      await refresh();
      showStatus('Note deleted.');
    } else if (action === 'delete-card') {
      if (!window.confirm('Delete this flashcard?')) return;
      await deleteItem('cards', id);
      if (reviewCardId === id) reviewCardId = null;
      answerVisible = false;
      await refresh();
      showStatus('Flashcard deleted.');
    } else if (action === 'delete-question') {
      if (!window.confirm('Delete this question and its attempts?')) return;
      await Promise.all([
        deleteItem('questions', id),
        ...state.attempts.filter((attempt) => attempt.questionId === id).map((attempt) => deleteItem('attempts', attempt.id))
      ]);
      await refresh();
      showStatus('Question deleted.');
    } else if (action === 'delete-exam') {
      if (!window.confirm('Delete this exam and all related data?')) return;
      await deleteExam(id);
      reviewCardId = null;
      answerVisible = false;
      await refresh();
      showStatus('Exam deleted.');
    }
  } catch (error) {
    showStatus(error.message || 'Something went wrong.', true);
  }
});

document.addEventListener('change', async (event) => {
  const select = event.target.closest?.('select[data-action="topic-status"]');
  if (!select) return;
  const topic = state.topics.find((item) => item.id === select.dataset.id);
  if (!topic) return;
  try {
    await putItem('topics', { ...topic, status: select.value });
    await refresh();
    showStatus('Topic status updated.');
  } catch (error) {
    showStatus(error.message || 'Something went wrong.', true);
  }
});

window.addEventListener('hashchange', () => {
  reviewCardId = null;
  answerVisible = false;
  render();
});

async function initialize() {
  try {
    await loadData();
    render();
  } catch (error) {
    app.innerHTML = `<section class="panel"><h1>Unable to open ExamFlow</h1><p>${escapeHtml(error.message)}</p></section>`;
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

initialize();
