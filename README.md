# Folio

Folio is a personal study planner for organizing subjects, topics, exam dates, availability, and study sessions. Its planner builds a dated schedule from the learner’s goals and constraints, then adjusts future work as sessions are edited or outcomes are recorded.

The app opens in an editable A-Level example workspace with four subjects and sample study history. Choose **Workspace** in Settings (or use the workspace selector) to start a separate personal planner. The example dates and history are generated relative to the current local date and time.

![Folio's example workspace showing the next study session, weekly activity, today's schedule, and exam dates](docs/overview.webp)

Built with Next.js, React, and TypeScript. Tailwind CSS and shadcn/ui support the interface, Recharts draws the analytics, and a pure TypeScript scheduling engine runs in the browser. Fonts and illustrations are served locally. Planning requires no API keys or paid services.

## Run locally

Use npm with Node.js 26 to match the release build. Node.js 24 and Node.js 22.13 or later on the 22.x line are also supported by the package configuration.

```bash
npm ci
npm run dev
```

Open the local URL printed by Next.js (normally `http://localhost:3000`). The project also provides these scripts:

```bash
npm run build       # production build
npm run start       # serve a production build
npm run typecheck   # TypeScript check
npm test            # unit tests (Vitest)
npm run test:e2e    # browser tests (Playwright)
```

Install the Playwright Chromium browser before running the end-to-end suite:

```bash
npx playwright install chromium
```

Playwright starts a local development server by default. Set `PLAYWRIGHT_BASE_URL` to test an already-running build, and optionally set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chromium browser. The suite exercises desktop and mobile layouts, onboarding, adaptive feedback, locking, analytics, and automated accessibility checks.

## What it does

- Manage subjects, exam dates, target grades, target mastery, priorities, prerequisites, and topic estimates.
- Set weekly availability, preferred study hours, daily study limits, breaks, rest days, and commitments.
- Schedule learning, practice, active recall, revision, and past-paper sessions.
- Record completed, partial, missed, or postponed sessions, with feedback and notes where applicable.
- Review the plan in Overview and Calendar, and follow subject progress and study history in Subjects and Analytics.
- Edit or lock a planned session; the planner checks manual placements against time, availability, commitments, breaks, daily limits, prerequisites, and exam dates.

For the scheduling rules and outcome handling, see [the planner algorithm](docs/algorithm.md). The system boundaries and data flow are described in [the architecture guide](docs/architecture.md).

The [final audit](docs/final-audit.md) records the scheduling, accessibility, persistence, and performance findings, the regression workflows, and the limits of the verification.

## Data and privacy

Folio currently stores planner workspaces and theme preference in this browser’s local storage (`folio.planner.v1` and `folio.theme.v1`). The demo and personal planner are stored separately. There is no account, cloud sync, or Supabase backend in the current app. Browser-local data is not a backup: clearing site data or moving to another browser/device can remove or leave behind this planner data. Avoid entering sensitive information.

## Deploy to Vercel

The [release guide](docs/release.md) covers the first GitHub push, commit-email privacy, Vercel project settings, and the hosted smoke check. The build uses the checked-in lockfile and requires no application environment variables.

## Current limitations and future work

- Data belongs to one browser profile; there is no sign-in, cross-device sync, or server-side backup.
- The example A-Level workspace is sample content for exploring the planner, not a prescribed curriculum or a prediction of exam performance.
- The deterministic scheduler fills a rolling 14-day window. It can flag a shortage even when a different arrangement would fit. Readiness reflects recorded mastery and student feedback.
- Future improvements include cross-device sync through Supabase Auth and a database, and evaluating schedule quality against representative student diaries.

