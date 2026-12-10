# Folio final audit

Audited on 10 December 2026. Three independent reviewers examined the scheduling engine, the planning interface and accessibility, and persistence, performance and code quality. The integration pass exercised student workflows through the browser and checked the stored timetable against a separate set of constraints.

## Verification results

| Check | Final result |
| --- | --- |
| Production build and standalone TypeScript check | Passed |
| Vitest | 41 passed, including one test covering 60 generated calendars |
| Playwright against the local production build | 38 passed, 19 on desktop Chrome and 19 with Pixel 7 emulation. No retries or skips. |
| Automated accessibility | Zero axe violations in the scanned views and dialogs under the selected WCAG 2.0 and 2.1 A/AA rules |

All identified high-impact defects passed their regression checks. The remaining risks and coverage limits are recorded below.

## Findings and fixes

| Impact | Reproduction | Resolution |
| --- | --- | --- |
| High | Two subjects compete for the last study block before the nearer exam. A highly weighted later subject or a revision block can displace required initial work. | The planner accounts for capacity up to deadlines and protects initial work and its prerequisites when a slot is needed. |
| High | Log yesterday’s study after a newer session has already been recorded. | New outcomes store their starting estimates. Later outcomes are replayed in study-date order while explicit topic reassessments are preserved. |
| High | Return to a stale tab and save after another tab changed the workspace. | On supporting browsers a Web Lock serializes writes. A snapshot check detects stale edits, preserves the newer save and prompts the student to retry. |
| High | An inactive workspace has invalid saved preferences. Switching to it previously threw a runtime error. | Both workspaces are validated before use. If a save cannot be read, Folio opens a temporary workspace and preserves the original stored bytes. |
| High | Save a session note while another tab holds the storage lock, then reload as soon as the editor closes. The write could be lost. | Editors wait for the write result before acknowledging a save. A regression test holds the lock, attempts to dismiss the editor, releases the lock and immediately reloads. |
| High | Enter year 10000 in a commitment and open the calendar. Rendering the saved date could crash the page. | Date inputs and calendar navigation enforce the supported years 0001 through 9999. The browser tests cover the upper limit and a week spanning a year boundary. |
| Medium | Edit only a session note, then regenerate the timetable. | The editor keeps the annotated session fixed. Changing a block’s activity or duration recalculates outstanding work. |
| Medium | Plan against a shorter horizon with sessions already booked beyond it, or schedule across midnight. | Retained bookings count toward workload. The scheduler observes breaks across the date boundary and accounts for short final blocks. |
| Medium | Open two adjacent one-minute events or dismiss an editor using Escape. | Calendar event hit areas remain distinguishable, and keyboard focus returns to a usable control. |
| Medium | Use a long, unbroken subject or topic name at a 320 px viewport. | Dashboard labels wrap inside their columns. The regression case previously widened the page to 433 px. |
| Medium | Resume an established workspace with a long study history. | Replanning indexes historical sessions by topic and date. Metric aggregation and chart rendering avoid repeated scans and sorts. |

Other corrections include atomic onboarding saves, midnight form inputs, pre-paint restoration of the saved dark theme, chart contrast and text alternatives, and using actual studied minutes in partial-session summaries.

## Student workflows

- Created a personal plan with a 240-minute topic, an exam, a 40-minute session preference and a weekly rest day. Verified availability, exam bounds, breaks, daily budgets and prerequisite ordering against stored sessions.
- Reopened the planner after a missed block, logged 40 minutes retrospectively, then studied 12 minutes of the next block. The overview showed 52 minutes studied and 188 minutes remaining. Postponing the remaining work held it until the selected date, and a reload preserved the outcomes.
- Added, edited and locked sessions and commitments. Verified that overlapping a locked session raised a warning and moving the commitment cleared it.
- Tested cross-tab conflict handling, delayed writes, damaged storage and exhausted storage quota in isolated browser contexts. With storage full, the edit stayed available for the visit, the earlier save remained readable and the student saw a warning. An independent mobile check also held the save lock while changing the daily time limit to 65 minutes, released it, and verified the limit after an immediate reload.
- Generated 60 reproducible student calendars spanning leap days and year boundaries. An independent checker verified the timetable constraints before and after a missed session and checked that replanning the same inputs produced the same timetable.
- Exercised day and week calendars, keyboard focus, dialog dismissal, light/dark themes, narrow-screen layouts, and accessible chart values. Automated scans used axe WCAG 2.0/2.1 A/AA rules.

## Scheduling measurements

Local Node.js 26, a fixed planning time of 12 May 2026 at 10:30 and a 14-day horizon. Values are median milliseconds across nine scheduler runs. These synthetic fixtures model increasing history sizes.

| Subjects | Topics | Session records | Before | After |
| ---: | ---: | ---: | ---: | ---: |
| 4 | 12 | 127 | 9.16 | 4.28 |
| 8 | 24 | 420 | 73.47 | 5.76 |
| 12 | 36 | 1,980 | 432.21 | 9.46 |

The 420-record and 1,980-record fixtures contain 70 and 220 days of completed 40-minute study records, respectively. Subjects have exams 35–49 days away. In the largest fixture, deriving dashboard metrics fell from 3.48 ms to 0.52 ms. Validating and decoding saved data increased from 0.86 ms to 3.15 ms. Metric and decoding measurements use 27 runs each.

## Browser performance

Five cold browser contexts per viewport loaded the production overview over localhost without throttling. Moving the full chart library off the overview reduced JavaScript transfer from 291 to 173 KiB at both widths. Total subresource transfer fell from 451 to 333 KiB. The final loads made zero external requests and produced no console errors or warnings.

| Viewport | Median largest contentful paint, before → after | Median cumulative layout shift, before → after |
| --- | ---: | ---: |
| Desktop, 1440 × 900 | 268 → 640 ms | 0.002 → 0.002 |
| Mobile width, 390 × 900 | 256 → 604 ms | 0.029 → 0.057 |

The final build transferred less JavaScript but painted later in these local runs. One final desktop run returned no paint entry, leaving four valid desktop paint measurements. These timings describe this machine and connection. Production traffic and physical-device measurements would be needed to establish a field trend.

## Reproducing the checks

Run `npm run typecheck`, `npm test` and `npm run build`. For browser checks against a production build, start it with `npm run start`, point `PLAYWRIGHT_BASE_URL` at that server, then run `npm run test:e2e`. Install Chromium with `npx playwright install chromium` or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an existing Chromium executable.

## Coverage limits

The scheduler is a heuristic. Feasibility warnings describe the plan it generated and its estimate of future capacity. Older session records may lack the evidence to reconstruct historical mastery. In that case Folio preserves the known snapshots. A full browser storage quota or denied storage access limits changes to the current visit. Browsers without Web Locks use a snapshot check, which leaves a small race for exactly simultaneous writes. Chromium desktop and mobile emulation were tested. Physical devices, Safari, Firefox, and manual screen-reader sessions were outside this run.
