import { Role, ToolResponse } from '../types';
import { canAccessStudent } from '../auth';
import { getStore, getNow } from '../data/store';

export function listSessions(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const { student_id, status } = args;

  if (typeof student_id !== 'string' || student_id.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"student_id" is required.' } };
  }

  if (status !== undefined && status !== 'upcoming' && status !== 'past') {
    return { ok: false, error: { code: 'invalid_request', message: '"status" must be "upcoming", "past", or omitted.' } };
  }

  if (!canAccessStudent(caller_id, role, student_id)) {
    return { ok: false, error: { code: 'forbidden', message: 'You are not authorised to view this student\'s sessions.' } };
  }

  const { sessions } = getStore();
  const now = getNow();

  let results = sessions.filter(s => s.student_id === student_id);

  if (status === 'upcoming') {
    results = results.filter(s => new Date(s.start) >= now);
  } else if (status === 'past') {
    results = results.filter(s => new Date(s.start) < now);
  }

  // Sort by start time, earliest first
  results.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  // Never expose internal_note. Map summary_for_family -> summary.
  const isInternalCaller = role === 'coach';

  return {
    ok: true,
    data: {
      sessions: results.map(s => {
        const base = {
          session_id: s.session_id,
          student_id: s.student_id,
          type: s.type,
          mentor_name: s.mentor_name,
          start: s.start,
          duration_min: s.duration_min,
          status: s.status,
          summary: s.summary_for_family || null,
        };
        // Coaches may see the internal note
        if (isInternalCaller) {
          return { ...base, internal_note: s.internal_note ?? null };
        }
        return base;
      }),
    },
  };
}
