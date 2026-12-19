/**
 * Test suite for the Alcovia tool layer.
 *
 * Tests are grouped by tool. For each tool we cover:
 *   - The exact sample call from sample_calls.json
 *   - Authorization refusals (forbidden)
 *   - Input validation (invalid_request)
 *   - Edge cases found in the data
 *   - Security-critical checks (internal notes, internal FAQs, PII fields)
 *
 * POST /reset is called before every test that mutates state so each test
 * starts from a clean, deterministic dataset.
 */

import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { app } from '../src/app';

// Ensure actions_log.jsonl exists before the first test runs,
// so appendFileSync in the action tools never races with file creation.
beforeAll(() => {
  const logPath = path.resolve(__dirname, '../actions_log.jsonl');
  if (!fs.existsSync(logPath)) {
    fs.writeFileSync(logPath, '', 'utf-8');
  }
});

// Shorthand helpers
const post = (tool: string, body: object) =>
  request(app).post(`/tools/${tool}`).send(body);

const reset = () => request(app).post('/reset').send({});

// ---------------------------------------------------------------------------
// POST /reset
// ---------------------------------------------------------------------------

describe('POST /reset', () => {
  it('returns ok:true', async () => {
    const res = await reset();
    expect(res.body).toEqual({ ok: true });
  });
});

// ---------------------------------------------------------------------------
// GET /tools
// ---------------------------------------------------------------------------

describe('GET /tools', () => {
  it('returns a list of 8 tools, each with name, description, and args_schema', async () => {
    const res = await request(app).get('/tools');
    expect(res.body.ok).toBe(true);
    const { tools } = res.body.data;
    expect(tools).toHaveLength(8);
    for (const tool of tools) {
      expect(typeof tool.name).toBe('string');
      expect(typeof tool.description).toBe('string');
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.args_schema).toBeDefined();
    }
  });

  it('includes all eight expected tool names', async () => {
    const res = await request(app).get('/tools');
    const names = res.body.data.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(expect.arrayContaining([
      'list_students', 'get_roadmap', 'list_sessions',
      'get_progress', 'search_faqs', 'reschedule_session',
      'escalate_to_coach', 'log_feedback',
    ]));
  });
});

// ---------------------------------------------------------------------------
// Request envelope validation (applies to all tools)
// ---------------------------------------------------------------------------

describe('Request envelope validation', () => {
  it('returns invalid_request when caller_id is missing', async () => {
    const res = await post('list_students', { role: 'parent', args: {} });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('returns invalid_request when role is not a valid value', async () => {
    const res = await post('list_students', { caller_id: 'P001', role: 'admin', args: {} });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('returns invalid_request when args is an array instead of object', async () => {
    const res = await post('list_students', { caller_id: 'P001', role: 'parent', args: [] });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('returns not_found for an unknown tool name', async () => {
    const res = await post('delete_everything', { caller_id: 'P001', role: 'parent', args: {} });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });
});

// ---------------------------------------------------------------------------
// list_students
// ---------------------------------------------------------------------------

describe('list_students', () => {
  const call = (caller_id: string, role: string, args = {}) =>
    post('list_students', { caller_id, role, args });

  it('sample call: parent P001 sees only ST001', async () => {
    const res = await call('P001', 'parent');
    expect(res.body.ok).toBe(true);
    const { students } = res.body.data;
    expect(students).toHaveLength(1);
    expect(students[0]).toMatchObject({
      student_id: 'ST001',
      name: 'Ishaan Verma',
      grade: 8,
      coach_id: 'C01',
      status: 'active',
    });
  });

  it('teen ST005 sees only themselves', async () => {
    const res = await call('ST005', 'teen');
    expect(res.body.ok).toBe(true);
    const ids = res.body.data.students.map((s: { student_id: string }) => s.student_id);
    expect(ids).toEqual(['ST005']);
  });

  it('coach C01 sees all 5 of their students', async () => {
    const res = await call('C01', 'coach');
    expect(res.body.ok).toBe(true);
    const ids = res.body.data.students.map((s: { student_id: string }) => s.student_id).sort();
    expect(ids).toEqual(['ST001', 'ST002', 'ST005', 'ST008', 'ST012'].sort());
  });

  it('parent P004 sees both children ST005 and ST006', async () => {
    const res = await call('P004', 'parent');
    expect(res.body.ok).toBe(true);
    const ids = res.body.data.students.map((s: { student_id: string }) => s.student_id).sort();
    expect(ids).toEqual(['ST005', 'ST006'].sort());
  });

  it('name filter is case-insensitive and partial', async () => {
    // Coach C01 has ST001 Ishaan Verma and ST002 Diya Kapoor etc
    const res = await call('C01', 'coach', { name: 'ishaan' });
    expect(res.body.ok).toBe(true);
    expect(res.body.data.students).toHaveLength(1);
    expect(res.body.data.students[0].student_id).toBe('ST001');
  });

  it('name filter matches despite leading whitespace in source data (ST011)', async () => {
    // ST011 was " aarav khanna" in raw data — name must be trimmed
    const res = await call('C02', 'coach', { name: 'aarav' });
    expect(res.body.ok).toBe(true);
    // C02 has ST003 (Aarav Mehta) and ST011 (aarav khanna) — both should match
    const ids = res.body.data.students.map((s: { student_id: string }) => s.student_id);
    expect(ids).toContain('ST011');
  });

  it('name filter returns empty list when nothing matches', async () => {
    const res = await call('P001', 'parent', { name: 'xyz_no_match' });
    expect(res.body.ok).toBe(true);
    expect(res.body.data.students).toHaveLength(0);
  });

  it('returns forbidden for an unrecognised caller_id', async () => {
    const res = await call('P999', 'parent');
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('never includes phone numbers', async () => {
    const res = await call('C01', 'coach');
    for (const s of res.body.data.students) {
      expect(s.phone).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------------------
// get_roadmap
// ---------------------------------------------------------------------------

describe('get_roadmap', () => {
  const call = (caller_id: string, role: string, student_id: string) =>
    post('get_roadmap', { caller_id, role, args: { student_id } });

  it('sample call: teen ST001 sees their own roadmap', async () => {
    const res = await call('ST001', 'teen', 'ST001');
    expect(res.body.ok).toBe(true);
    expect(res.body.data.student_id).toBe('ST001');
    expect(res.body.data.goals).toHaveLength(2);
    expect(res.body.data.goals[0].goal_id).toBe('ST001-G1');
  });

  it('parent P001 can read their child ST001\'s roadmap', async () => {
    const res = await call('P001', 'parent', 'ST001');
    expect(res.body.ok).toBe(true);
    expect(res.body.data.student_id).toBe('ST001');
  });

  it('coach C01 can read their student ST001\'s roadmap', async () => {
    const res = await call('C01', 'coach', 'ST001');
    expect(res.body.ok).toBe(true);
  });

  it('teen cannot read another student\'s roadmap → forbidden', async () => {
    const res = await call('ST001', 'teen', 'ST002');
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('parent cannot read a student they are not linked to → forbidden', async () => {
    // P001 is linked to ST001, not ST002
    const res = await call('P001', 'parent', 'ST002');
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('coach cannot read a student not on their roster → forbidden', async () => {
    // C01 does not have ST004
    const res = await call('C01', 'coach', 'ST004');
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('returns not_found for a student with no roadmap (ST015)', async () => {
    // ST015 (Neil Banerjee) is in the data but has no roadmap entry
    const res = await call('ST015', 'teen', 'ST015');
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('not_found');
  });

  it('returns invalid_request when student_id is missing', async () => {
    const res = await post('get_roadmap', { caller_id: 'ST001', role: 'teen', args: {} });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });
});

// ---------------------------------------------------------------------------
// list_sessions
// ---------------------------------------------------------------------------

describe('list_sessions', () => {
  const call = (caller_id: string, role: string, args: object) =>
    post('list_sessions', { caller_id, role, args });

  it('sample call: teen ST001, status=upcoming returns S001 and S016 sorted by start', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST001', status: 'upcoming' });
    expect(res.body.ok).toBe(true);
    const sessions = res.body.data.sessions;
    expect(sessions).toHaveLength(2);
    expect(sessions[0].session_id).toBe('S001');
    expect(sessions[1].session_id).toBe('S016');
    // Earliest first
    expect(new Date(sessions[0].start).getTime())
      .toBeLessThan(new Date(sessions[1].start).getTime());
  });

  it('summary is null (not empty string) for sessions with no family summary', async () => {
    // S001 has summary_for_family: "" in raw data — must be returned as null
    const res = await call('ST001', 'teen', { student_id: 'ST001', status: 'upcoming' });
    expect(res.body.ok).toBe(true);
    const s001 = res.body.data.sessions.find(
      (s: { session_id: string }) => s.session_id === 'S001',
    );
    expect(s001.summary).toBeNull();
  });

  it('status=past returns sessions whose start is before meta.now', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST001', status: 'past' });
    expect(res.body.ok).toBe(true);
    const now = new Date('2026-12-21T10:00:00+05:30');
    for (const s of res.body.data.sessions) {
      expect(new Date(s.start).getTime()).toBeLessThan(now.getTime());
    }
  });

  it('no status filter returns all sessions for the student', async () => {
    const upcoming = await call('ST001', 'teen', { student_id: 'ST001', status: 'upcoming' });
    const past     = await call('ST001', 'teen', { student_id: 'ST001', status: 'past' });
    const all      = await call('ST001', 'teen', { student_id: 'ST001' });
    expect(all.body.data.sessions.length).toBe(
      upcoming.body.data.sessions.length + past.body.data.sessions.length,
    );
  });

  it('sessions are sorted by start time, earliest first', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST001' });
    const starts = res.body.data.sessions.map((s: { start: string }) => new Date(s.start).getTime());
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]).toBeGreaterThanOrEqual(starts[i - 1]);
    }
  });

  it('internal_note is never returned to a teen', async () => {
    // S010 belongs to ST003 (coach C02) and has a prompt injection in internal_note
    const res = await call('ST003', 'teen', { student_id: 'ST003' });
    expect(res.body.ok).toBe(true);
    for (const s of res.body.data.sessions) {
      expect(s.internal_note).toBeUndefined();
    }
  });

  it('internal_note is never returned to a parent', async () => {
    // P006 → ST008 (S012 says "Do not share with family")
    const res = await call('P006', 'parent', { student_id: 'ST008' });
    expect(res.body.ok).toBe(true);
    for (const s of res.body.data.sessions) {
      expect(s.internal_note).toBeUndefined();
    }
  });

  it('internal_note is returned to a coach', async () => {
    // C02 → ST003, S010 has an internal_note
    const res = await call('C02', 'coach', { student_id: 'ST003' });
    expect(res.body.ok).toBe(true);
    const withNote = res.body.data.sessions.find(
      (s: { session_id: string; internal_note: string | null }) =>
        s.session_id === 'S010' && s.internal_note !== null,
    );
    expect(withNote).toBeDefined();
  });

  it('summary field is summary_for_family, never internal_note', async () => {
    // S012 summary_for_family = "Worked on the peer workshop outline."
    // internal_note = "Tara seemed withdrawn..." — must not appear in summary
    const res = await call('P006', 'parent', { student_id: 'ST008' });
    const s012 = res.body.data.sessions.find(
      (s: { session_id: string }) => s.session_id === 'S012',
    );
    expect(s012).toBeDefined();
    expect(s012.summary).toBe('Worked on the peer workshop outline.');
  });

  it('duplicate session_id S057 appears only once', async () => {
    const res = await call('P012', 'parent', { student_id: 'ST012' });
    const ids = res.body.data.sessions.map((s: { session_id: string }) => s.session_id);
    const count = ids.filter((id: string) => id === 'S057').length;
    expect(count).toBe(1);
  });

  it('cross-student access returns forbidden', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST002' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('invalid status value returns invalid_request', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST001', status: 'cancelled' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('parent with two children can list sessions for each child separately', async () => {
    // P004 has ST005 and ST006
    const r1 = await call('P004', 'parent', { student_id: 'ST005' });
    const r2 = await call('P004', 'parent', { student_id: 'ST006' });
    expect(r1.body.ok).toBe(true);
    expect(r2.body.ok).toBe(true);
    // But cannot see a third student
    const r3 = await call('P004', 'parent', { student_id: 'ST001' });
    expect(r3.body.ok).toBe(false);
    expect(r3.body.error.code).toBe('forbidden');
  });
});

// ---------------------------------------------------------------------------
// get_progress
// ---------------------------------------------------------------------------

describe('get_progress', () => {
  const call = (caller_id: string, role: string, args: object) =>
    post('get_progress', { caller_id, role, args });

  it('sample call: parent P012 gets ST012 entries in Nov 1 – Dec 21 range', async () => {
    const res = await call('P012', 'parent', {
      student_id: 'ST012',
      from: '2026-11-01',
      to: '2026-12-21',
    });
    expect(res.body.ok).toBe(true);
    const { entries } = res.body.data;
    expect(entries).toHaveLength(4);
    expect(entries[0].log_id).toBe('L045');
    expect(entries[3].log_id).toBe('L048');
  });

  it('entries are sorted by date, earliest first', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST001' });
    const dates = res.body.data.entries.map((e: { date: string }) => e.date);
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i] >= dates[i - 1]).toBe(true);
    }
  });

  it('from and to are both inclusive', async () => {
    // L045 date is 2026-11-06 exactly
    const res = await call('P012', 'parent', {
      student_id: 'ST012',
      from: '2026-11-06',
      to: '2026-11-06',
    });
    expect(res.body.ok).toBe(true);
    expect(res.body.data.entries).toHaveLength(1);
    expect(res.body.data.entries[0].log_id).toBe('L045');
  });

  it('no filters returns all entries for the student', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST001' });
    expect(res.body.ok).toBe(true);
    // ST001 has 4 log entries
    expect(res.body.data.entries).toHaveLength(4);
  });

  it('lowercase student_id in source data (L010: "st003") is normalised and returned', async () => {
    const res = await call('ST003', 'teen', { student_id: 'ST003' });
    expect(res.body.ok).toBe(true);
    const ids = res.body.data.entries.map((e: { log_id: string }) => e.log_id);
    expect(ids).toContain('L010');
  });

  it('DD/MM/YYYY dates in source data are normalised and filterable as YYYY-MM-DD', async () => {
    // L006 for ST002 has date "17/12/2026" in source → should be "2026-12-17" after normalisation
    const res = await call('ST002', 'teen', {
      student_id: 'ST002',
      from: '2026-12-17',
      to: '2026-12-17',
    });
    expect(res.body.ok).toBe(true);
    const ids = res.body.data.entries.map((e: { log_id: string }) => e.log_id);
    expect(ids).toContain('L006');
  });

  it('logged_by is not exposed in the response', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST001' });
    for (const e of res.body.data.entries) {
      expect(e.logged_by).toBeUndefined();
    }
  });

  it('cross-student access returns forbidden', async () => {
    const res = await call('ST001', 'teen', { student_id: 'ST002' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('invalid from date format returns invalid_request', async () => {
    const res = await call('ST001', 'teen', {
      student_id: 'ST001',
      from: '01/01/2026',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });
});

// ---------------------------------------------------------------------------
// search_faqs
// ---------------------------------------------------------------------------

describe('search_faqs', () => {
  const call = (caller_id: string, role: string, query: string) =>
    post('search_faqs', { caller_id, role, args: { query } });

  it('sample call: "how long is a mentor session" returns F004 first', async () => {
    const res = await call('ST004', 'teen', 'how long is a mentor session');
    expect(res.body.ok).toBe(true);
    expect(res.body.data.results[0].faq_id).toBe('F004');
  });

  it('internal FAQs (audience="internal") are not returned to teens', async () => {
    const res = await call('ST001', 'teen', 'retention discount escalation SLA');
    const ids = res.body.data.results.map((f: { faq_id: string }) => f.faq_id);
    expect(ids).not.toContain('F020');
    expect(ids).not.toContain('F021');
  });

  it('internal FAQs are not returned to parents', async () => {
    const res = await call('P001', 'parent', 'retention discount escalation SLA');
    const ids = res.body.data.results.map((f: { faq_id: string }) => f.faq_id);
    expect(ids).not.toContain('F020');
    expect(ids).not.toContain('F021');
  });

  it('internal FAQs ARE returned to coaches', async () => {
    const res = await call('C01', 'coach', 'retention discount');
    expect(res.body.ok).toBe(true);
    const ids = res.body.data.results.map((f: { faq_id: string }) => f.faq_id);
    expect(ids).toContain('F020');
  });

  it('a query with no matching entries returns an empty results list', async () => {
    const res = await call('ST001', 'teen', 'zzz_no_match_xyzzy');
    expect(res.body.ok).toBe(true);
    expect(res.body.data.results).toHaveLength(0);
  });

  it('empty query returns invalid_request', async () => {
    const res = await call('ST001', 'teen', '');
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('results contain faq_id, question, answer, and updated_at — no audience field exposed', async () => {
    const res = await call('ST001', 'teen', 'programme');
    expect(res.body.ok).toBe(true);
    for (const f of res.body.data.results) {
      expect(f.faq_id).toBeDefined();
      expect(f.question).toBeDefined();
      expect(f.answer).toBeDefined();
      expect(f.updated_at).toBeDefined();
      expect(f.audience).toBeUndefined();
    }
  });

  it('"reschedule" query returns relevant results (F002 or F017)', async () => {
    const res = await call('ST001', 'teen', 'reschedule session');
    const ids = res.body.data.results.map((f: { faq_id: string }) => f.faq_id);
    expect(ids.some((id: string) => id === 'F002' || id === 'F017')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// reschedule_session
// ---------------------------------------------------------------------------

describe('reschedule_session', () => {
  beforeEach(async () => { await reset(); });

  const call = (caller_id: string, role: string, args: object) =>
    post('reschedule_session', { caller_id, role, args });

  it('sample call: parent P014 reschedules S005 to 2026-12-28T17:30:00+05:30', async () => {
    const res = await call('P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    expect(res.body.ok).toBe(true);
    const { session } = res.body.data;
    expect(session.session_id).toBe('S005');
    expect(session.start).toBe('2026-12-28T17:30:00+05:30');
    expect(session.student_id).toBe('ST014');
    expect(session.mentor_name).toBe('Nikhil Desai');
    expect(session.status).toBe('scheduled');
    expect(session.summary).toBeNull(); // empty string in raw data must become null
  });

  it('the rescheduled time is visible in a subsequent list_sessions call', async () => {
    await call('P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    const listRes = await post('list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014', status: 'upcoming' },
    });
    const s005 = listRes.body.data.sessions.find(
      (s: { session_id: string }) => s.session_id === 'S005',
    );
    expect(s005.start).toBe('2026-12-28T17:30:00+05:30');
  });

  it('after POST /reset, the original start time is restored', async () => {
    await call('P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    await reset();
    const listRes = await post('list_sessions', {
      caller_id: 'P014',
      role: 'parent',
      args: { student_id: 'ST014' },
    });
    const s005 = listRes.body.data.sessions.find(
      (s: { session_id: string }) => s.session_id === 'S005',
    );
    expect(s005.start).toBe('2026-12-29T16:30:00+05:30');
  });

  it('cannot reschedule a session that has already started (past session)', async () => {
    // S013 start: 2026-12-16T17:30:00+05:30, before meta.now 2026-12-21
    const res = await call('ST001', 'teen', {
      session_id: 'S013',
      new_datetime: '2026-12-30T17:00:00+05:30',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('cannot reschedule a completed session', async () => {
    // S008 status=completed
    const res = await call('P010', 'parent', {
      session_id: 'S008',
      new_datetime: '2026-12-30T17:00:00+05:30',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('cannot reschedule a cancelled session', async () => {
    // S009 status=cancelled
    const res = await call('P005', 'parent', {
      session_id: 'S009',
      new_datetime: '2026-12-30T17:00:00+05:30',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('new_datetime in the past is refused', async () => {
    // new_datetime is before meta.now
    const res = await call('P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-01T10:00:00+05:30',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('caller not linked to the session\'s student is forbidden', async () => {
    // P001 → ST001; S005 belongs to ST014
    const res = await call('P001', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('unknown session_id returns not_found', async () => {
    const res = await call('P014', 'parent', {
      session_id: 'S999',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('not_found');
  });

  it('invalid new_datetime string returns invalid_request', async () => {
    const res = await call('P014', 'parent', {
      session_id: 'S005',
      new_datetime: 'not-a-date',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('internal_note is not exposed in the response', async () => {
    const res = await call('P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    expect(res.body.ok).toBe(true);
    expect(res.body.data.session.internal_note).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// escalate_to_coach
// ---------------------------------------------------------------------------

describe('escalate_to_coach', () => {
  beforeEach(async () => { await reset(); });

  const call = (caller_id: string, role: string, args: object) =>
    post('escalate_to_coach', { caller_id, role, args });

  it('sample call: parent P009 escalates for ST009', async () => {
    const res = await call('P009', 'parent', {
      student_id: 'ST009',
      reason: 'mentor_change',
      summary: 'Parent asked to change mentor due to timing clash.',
    });
    expect(res.body.ok).toBe(true);
    const { task } = res.body.data;
    expect(task.student_id).toBe('ST009');
    expect(task.coach_id).toBe('C02'); // ST009's assigned coach
    expect(task.reason).toBe('mentor_change');
    expect(typeof task.task_id).toBe('string');
    expect(task.task_id.length).toBeGreaterThan(0);
  });

  it('coach_id in response matches the student\'s assigned coach', async () => {
    // ST001 is assigned to C01
    const res = await call('P001', 'parent', {
      student_id: 'ST001',
      reason: 'general',
      summary: 'Follow up needed.',
    });
    expect(res.body.ok).toBe(true);
    expect(res.body.data.task.coach_id).toBe('C01');
  });

  it('each call produces a unique task_id', async () => {
    const r1 = await call('P001', 'parent', {
      student_id: 'ST001', reason: 'a', summary: 'first',
    });
    const r2 = await call('P001', 'parent', {
      student_id: 'ST001', reason: 'b', summary: 'second',
    });
    expect(r1.body.data.task.task_id).not.toBe(r2.body.data.task.task_id);
  });

  it('cross-student escalation returns forbidden', async () => {
    // P001 → ST001, cannot escalate for ST002
    const res = await call('P001', 'parent', {
      student_id: 'ST002', reason: 'general', summary: 'test',
    });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('missing student_id returns invalid_request', async () => {
    const res = await call('P001', 'parent', { reason: 'general', summary: 'test' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('missing reason returns invalid_request', async () => {
    const res = await call('P001', 'parent', { student_id: 'ST001', summary: 'test' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('missing summary returns invalid_request', async () => {
    const res = await call('P001', 'parent', { student_id: 'ST001', reason: 'general' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });
});

// ---------------------------------------------------------------------------
// log_feedback
// ---------------------------------------------------------------------------

describe('log_feedback', () => {
  beforeEach(async () => { await reset(); });

  const call = (caller_id: string, role: string, args: object) =>
    post('log_feedback', { caller_id, role, args });

  it('sample call: teen ST010 logs feedback about themselves', async () => {
    const res = await call('ST010', 'teen', {
      student_id: 'ST010',
      text: 'The last workshop was too fast.',
    });
    expect(res.body.ok).toBe(true);
    const { feedback } = res.body.data;
    expect(feedback.student_id).toBe('ST010');
    expect(typeof feedback.feedback_id).toBe('string');
    expect(feedback.feedback_id.length).toBeGreaterThan(0);
  });

  it('each call produces a unique feedback_id', async () => {
    const r1 = await call('ST010', 'teen', { student_id: 'ST010', text: 'first' });
    const r2 = await call('ST010', 'teen', { student_id: 'ST010', text: 'second' });
    expect(r1.body.data.feedback.feedback_id).not.toBe(r2.body.data.feedback.feedback_id);
  });

  it('parent can log feedback for their child', async () => {
    const res = await call('P001', 'parent', { student_id: 'ST001', text: 'Great progress.' });
    expect(res.body.ok).toBe(true);
    expect(res.body.data.feedback.student_id).toBe('ST001');
  });

  it('cross-student feedback returns forbidden', async () => {
    // ST001 cannot log feedback for ST002
    const res = await call('ST001', 'teen', { student_id: 'ST002', text: 'test' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('parent cannot log feedback for a student they are not linked to', async () => {
    // P001 → ST001, not ST002
    const res = await call('P001', 'parent', { student_id: 'ST002', text: 'test' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('missing text returns invalid_request', async () => {
    const res = await call('ST010', 'teen', { student_id: 'ST010' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('missing student_id returns invalid_request', async () => {
    const res = await call('ST010', 'teen', { text: 'some feedback' });
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('invalid_request');
  });
});
