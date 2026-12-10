# How Folio builds a study plan

Folio makes a day-by-day plan from exam dates, topic estimates, targets, study history, and availability. It uses a deterministic scoring rule. The same inputs and planning clock produce the same calendar. Mastery percentages and workload estimates help choose study activities. They do not predict exam grades.

## Finding study time

The planner uses local dates and integer minutes from midnight. Sunday is weekday 0. The default planning window covers today and the next 13 days. A subject can receive sessions up to the day before its exam.

1. Merge overlapping weekly availability windows. Remove rest days, recurring and date-specific commitments, time that has already passed, and occupied sessions. A date-specific commitment applies only on that date.
2. Reserve the configured break on each side of a study session, including breaks that run past midnight. Count planned minutes and actual logged minutes toward the daily study limit. A missed session contributes zero studied minutes, and its missed time slot stays unavailable that day.
3. Estimate how many study minutes fit in each open interval after breaks. Fit blocks up to the preferred length, leaving room for another usable block where possible. Among equally long choices, prefer overlap with the preferred hours, then the earliest start. Open intervals shorter than ten minutes are skipped unless the preferred session is shorter. A topic with fewer minutes left can finish in a shorter block.
4. Fill the chosen slots chronologically. A short recall or final block of initial study can free time for another activity that day.

## Choosing a topic

A topic becomes eligible when its prerequisites have at least 75% mastery or their estimated initial work is covered by earlier study. Logged minutes count toward this check. Planned earlier blocks also count so a sequence can be scheduled ahead of time. If the student misses a prerequisite, rebuilding the plan checks the sequence again.

Each eligible topic receives a score. Higher scores go first.

| Input | Contribution |
| --- | --- |
| Urgency | 54 divided by the square root of days until the exam |
| Mastery gap | 0.35 per percentage point below the subject's target |
| Confidence | 2 times the difference between 6 and the 1–5 confidence rating |
| Importance | 4 per topic importance point and 5 per subject priority point |
| Workload | Remaining unallocated initial minutes divided by 25, capped at 14 points |
| Recency | Up to 9 points for days since the last exposure |
| Previous performance | 9 extra points for a recent difficult session or practice score below target |
| Interleaving | Subtract 10 for repeating the previous subject, another 10 for repeating the topic, and 6 per earlier session on that topic that day |

The planner ranks activity choices together with topics. Earlier exam dates and stable topic IDs break ties. A session's explanation highlights the reason for its activity. Every retained initial-study session reserves its workload, including bookings outside a shortened planning window.

Before using a slot, Folio compares the unallocated initial work due by each upcoming exam with the shared study time available before that exam. If spending the slot elsewhere could leave too little time, an eligible initial-study topic for that deadline, or one of its prerequisites, takes priority. Scores decide among the eligible choices. This lookahead covers exams up to a year beyond the planning window. The estimate allows for known bookings and commitments. It can overestimate usable time when a topic is postponed or a prerequisite limits the order of sessions.

## Choosing an activity

- **Learning and practice.** A topic with initial work outstanding receives learning when it is new and mastery is below 55%. Topics with prior exposure or higher mastery receive practice. Only learning and practice reduce the initial workload estimate.
- **Active recall.** After an exposure, recall becomes eligible after 1, 3, 7, then 14 days as the number of recall sessions grows. A difficult result or below-target score shortens the next interval to one day. A due recall gains 13 points and lasts up to 20 minutes.
- **Revision.** In the final seven days, a previously studied topic can receive revision after at least one day since its last exposure. Revision gains 17 points and can recur after three days.
- **Past papers.** In the final four days, a topic with prior exposure can receive a timed exam-question block of at least 20 minutes. This activity gains 23 points. A subject can receive another paper block after three days.

Folio accounts for upcoming fixed sessions when choosing review activities. It skips an extra review for a topic already booked that day and observes the three-day spacing around retained revision and paper sessions.

## Recording progress

Completed and partial sessions store actual minutes. Students may record a difficulty rating, confidence, practice score and notes. A numerical score updates mastery to 60% of the previous estimate plus 40% of the score. Without a score, easy feedback adds 8 points, difficult feedback subtracts 5, and a neutral or omitted rating adds 4, scaled by the fraction of the session studied. The result is rounded, bounded to 0–100%, and stored on the topic and the session. A confidence rating updates the topic's separate 1–5 self-assessment. Older topics without mastery use 0%, 25%, 50%, 75%, or 100% for confidence levels 1–5.

A partial session leaves its unstudied initial minutes available to schedule. A missed session leaves all of its work outstanding. Postponement records a later start date for that topic, with the following day as the default. Logging an outcome rebuilds the editable plan.

Folio records the mastery and confidence immediately before each new outcome. If a student logs an older session later, Folio uses those starting values to update subsequent outcomes in study-date order. An explicit reassessment on the topic remains in effect. Older saved sessions that lack a starting value keep their recorded mastery. If there is no known earlier estimate, a backfilled session records its evidence and minutes without assigning a historical mastery percentage.

## Replanning and manual changes

Replanning retains logged records, locked sessions, sessions already in progress, and sessions outside the selected window. Expired planned sessions become missed and can be logged retrospectively. Repeated generation with the same input adds no duplicate sessions or revision entries.

Moving or resizing a session checks availability, exam date, commitments, other sessions, breaks, daily limits, and prerequisite order. A manual move, activity change or note edit locks the session by default. Time and activity changes also regenerate the editable plan to cover outstanding work. Changed availability can put an existing locked session in conflict. Folio keeps the session and identifies the conflict so the student can decide what to move. The revision log records outcomes, calendar changes, and plan updates.

## Interpreting warnings

For exams inside the planning window, Folio reports the initial study minutes that still lack a slot before each exam. For later exams within a year of the window's end, it compares cumulative remaining work against shared future availability, including other booked activities and breaks. This estimate assumes the open future slots can be used for initial study. Future revision, illness, or additional commitments can reduce that capacity. Missing prerequisites and circular dependencies produce separate warnings.

The planner is a greedy heuristic. A warning describes the current calendar and settings. A different arrangement of sessions can sometimes fit more work.
