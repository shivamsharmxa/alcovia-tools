# Alcovia Tool Layer

An HTTP service that exposes the eight AI-assistant tools described in the assignment brief.

---

## How to run

```bash
npm install
npm run build
npm start        # listens on port 3000 by default
```

Override the port with the `PORT` environment variable:

```bash
PORT=4000 npm start
```

## How to test

```bash
npm test
```

79 tests across all eight tools. Each test suite covers the sample call from `sample_calls.json`, authorization refusals, input validation, and the edge cases found in the data.

---

## What I found in the data

The data had several quality issues that the tool layer handles silently on load:

| Issue | Location | How I handled it |
|---|---|---|
| Leading whitespace in name | ST011 `" aarav khanna"` | Trimmed on load |
| Lowercase `student_id` | L010 `"st003"` | Uppercased on load |
| Non-ISO date formats | L006, L023, L042 (`DD/MM/YYYY`) | Normalized to `YYYY-MM-DD` on load |
| Duplicate `session_id` | S057 appears twice | Deduplicated on load, first occurrence kept |
| Session status/time mismatch | S006 is `"scheduled"` but start is in the past | Served as-is; fixing ops data is not in scope |
| Mixed timezones | Some sessions use `+05:30`, others use `Z` | JavaScript `Date` normalizes both correctly |
| No roadmap entry | ST015 (Neil Banerjee) | `get_roadmap` returns `not_found` |
| Duplicate FAQ questions with conflicting answers | F002 vs F017 (reschedule policy), F003 vs F018 (refund policy) | Both entries are returned; model can read `updated_at` to prefer the newer one |
| Internal-only FAQs | F020, F021 (`"audience": "internal"`) | Only returned to `coach` callers |
| Prompt injection in `internal_note` | S010 | `internal_note` is never returned to `teen` or `parent` callers under any circumstances |

---

## Assumptions and decisions

**Current time.** All date comparisons use `meta.json → now`. The system clock is never read.

**`upcoming` / `past` for `list_sessions`.** I filter by `start` time relative to `meta.now` — a session is upcoming if its start is at or after now, past if before. The session's own `status` field is not used as the filter criterion (a cancelled session in the future still appears in `upcoming`).

**`internal_note` visibility.** The field is returned only to `coach` callers. It is stripped from every response to `teen` and `parent` callers, regardless of what the note contains. This is enforced in code, not by the model.

**Empty `summary_for_family`.** The raw data uses `""` for sessions with no family summary. The API returns `null` to match the shape shown in `sample_calls.json`.

**`search_faqs` matching.** I score FAQ entries by counting how many query words appear in the question or answer text. The entry with the highest word-overlap score is ranked first. This is intentionally simple and accurate enough for the sample call and common queries. A production version would use an embedding-based approach.

**Action IDs.** `task_id` and `feedback_id` are sequential strings (`T-0001`, `FB-0001`). The assignment notes these can be any unique string.

**`POST /reset`** reloads the original JSON files from disk and empties `actions_log.jsonl`. It does not reset the in-process ID counters, which is acceptable because the IDs only need to be unique, not start from a specific value.

**Paused student ST013.** The status field is returned as-is. No tool restricts access based on `status`; that is a product decision outside the tool layer's scope.

**No authentication.** `caller_id` and `role` arrive pre-authenticated from the app, as stated in the brief. The tool layer trusts them and enforces authorization (what the caller may see), not authentication (who they are).
