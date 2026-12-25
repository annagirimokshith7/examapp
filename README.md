# ExamFlow

ExamFlow is a local-first study workspace for APPSC, SSC, RRB, banking, and custom government exam profiles.

## MVP features

- Exam profiles with category-based starter subjects
- Subject and topic syllabus tracking
- Notes with source references
- Flashcards with spaced-repetition review scheduling
- Previous-year questions with correctness attempts and accuracy tracking
- Dashboard with due cards, pending topics, upcoming exams, and PYQ accuracy
- JSON backup export and validated import
- Offline app shell and installable PWA support

Data is stored locally in IndexedDB. No account or backend service is required.

## Run locally

Requires Node.js 22 or newer.

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The server binds only to loopback.

To install the PWA on a phone or desktop, serve `public/` from your own HTTPS static host and use the browser's install option. Offline support starts after the app shell has been loaded once.

## Verify

```sh
npm test
node --check public/js/app.js
node --check public/js/core.js
node --check public/js/db.js
node --check public/sw.js
node --check server.js
```

## Current scope

This MVP does not include PDF ingestion, AI-generated study material, cloud synchronization, or native Android/Windows wrappers. Those remain planned follow-up work.
