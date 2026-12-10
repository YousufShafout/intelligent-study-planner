# Folio architecture

## Shape of the app

Folio is a browser-facing Next.js App Router application. The root route in `src/app/page.tsx` renders the workspace experience. The interactive workspace owns the active workspace state and passes planner state and change callbacks into the Overview, Calendar, Subjects, Analytics, and Settings views.

```mermaid
flowchart TD
  Page[App Router page] --> Workspace[Workspace shell and active state]
  Workspace --> Views[Overview · Calendar · Subjects · Analytics · Settings]
  Views --> Engine[Planner engine]
  Views --> Metrics[Progress metrics]
  Workspace <--> Storage[Browser local storage]
  Demo[Example workspace factory] --> Engine
  Engine --> State[PlannerState]
  State --> Storage
```

The app is organized into a small set of responsibilities:

| Area | Responsibility |
| --- | --- |
| `src/app/` | Next.js route, root layout, metadata, global styles, and app icon. |
| `src/components/` | Workspace shell and the planner screens and shared UI. |
| `src/lib/model.ts` | Shared domain types, defaults, labels, and mastery helper. |
| `src/lib/engine.ts` | Pure scheduling, validation, manual edit, and outcome operations. |
| `src/lib/demo.ts` | Empty personal planner and date-relative A-Level example data. |
| `src/lib/metrics.ts` | Derived subject, week, mastery, and session metrics for screens. |
| `src/lib/storage.ts` | Versioned browser-storage adapter, workspace selection, and saved-data decoding. |
| `docs/algorithm.md` | Detailed description of how the planner chooses and revises sessions. |

The interface uses the current browser’s local calendar date and time when it creates a default planning context. The domain represents dates as `YYYY-MM-DD`, times as integer minutes from local midnight, and weekdays with Sunday as `0`.

## State and persistence

`PlannerState` contains subjects, topics, preferences, commitments, sessions, and plan revision notes. The workspace layer keeps the editable state for the selected workspace and persists it in browser local storage. The example and personal workspaces are saved independently under `folio.planner.v1`; the theme preference uses `folio.theme.v1`.

The storage adapter validates both workspaces before use. Saves compare against the version this tab read and use an exclusive Web Lock when the browser supports one. Editors wait for the write result before confirming a change. A conflicting edit refreshes the tab and asks the student to retry. A damaged save remains untouched while a temporary workspace serves the current visit. If a write fails because storage is full, the app displays a notice and keeps the edit available for the visit.

This is local persistence only. The current design has no identity service, server database, synchronization, or server backup. Data is scoped to the browser profile and origin. Future Supabase/auth work would require an explicit account model, schema and migration path, secure server/client access rules, and an import or migration strategy for existing local data; those pieces are not implemented now.

## Planner boundary

The scheduling engine accepts a `PlannerState` plus a `PlanOptions` context (`today`, optional current minute, and optional horizon). It returns a `PlanResult` with a new state and warnings. UI code calls the engine for three principal operations:

- `generatePlan(state, options)` creates or refreshes upcoming study sessions from topics, estimates, constraints, past sessions, and exam dates.
- `editSession(state, id, edit, options)` validates a manual change. An invalid placement throws an error for the editor to display while preserving the original session.
- `recordOutcome(state, id, outcome, options)` records what happened and immediately recalculates the plan around that history.

The engine does not read browser storage or render UI. This keeps scheduling rules independently testable and leaves persistence and screen state with the workspace layer. `metrics.ts` derives display values from planner state rather than persisting duplicate totals. Refer to [algorithm.md](algorithm.md) for scoring, constraints, and revision behavior.

## Demo workspace

`demoPlanner(options)` creates four example A-Level subjects, topics, a small prerequisite relationship, commitments, preferences, and recent sample outcomes. Exam dates and generated history are based on the supplied local date, then the planner generates upcoming sessions. This makes the sample usable on different days without embedding a fixed demo clock. `emptyPlanner()` provides a separate blank starting state for a personal workspace.

The demo is editable. Switching to the personal workspace restores that workspace’s own subjects, preferences, sessions and history.

## Deployment and tests

The project uses Next.js and includes scripts in `package.json` for development, production build/start, type checking, Vitest unit tests, and Playwright end-to-end tests. Type checking generates Next.js types before running TypeScript. The [release guide](release.md) documents the Vercel settings and hosted smoke check. The build requires no deployment environment variables.

## Known boundaries

- Clearing browser storage, changing browser profile, or using another origin can make locally stored planner data unavailable.
- A planned schedule is a best-effort fit to the recorded constraints and inputs; it cannot know a learner’s full workload or guarantee an exam result.
- Sample A-Level content illustrates the workflow and should be replaced with the learner’s own subjects, topics, and dates.
- Authenticated storage, sync, and server-side persistence remain future work.

