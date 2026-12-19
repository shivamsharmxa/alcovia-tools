import { Role, ToolResponse } from '../types';
import { canAccessStudent } from '../auth';
import { getStore, getNow, updateSession, appendAction } from '../data/store';

export function rescheduleSession(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const { session_id, new_datetime } = args;

  if (typeof session_id !== 'string' || session_id.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"session_id" is required.' } };
  }

  if (typeof new_datetime !== 'string' || new_datetime.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"new_datetime" is required.' } };
  }

  const newStart = new Date(new_datetime);
  if (isNaN(newStart.getTime())) {
    return { ok: false, error: { code: 'invalid_request', message: '"new_datetime" is not a valid ISO 8601 datetime.' } };
  }

  const { sessions } = getStore();
  const session = sessions.find(s => s.session_id === session_id);

  if (!session) {
    return { ok: false, error: { code: 'not_found', message: `Session ${session_id} not found.` } };
  }

  if (!canAccessStudent(caller_id, role, session.student_id)) {
    return { ok: false, error: { code: 'forbidden', message: 'You are not authorised to reschedule this session.' } };
  }

  const now = getNow();

  // Cannot reschedule sessions that have already started
  if (new Date(session.start) < now) {
    return { ok: false, error: { code: 'invalid_request', message: 'This session has already passed and cannot be rescheduled.' } };
  }

  // Can only reschedule sessions that are in "scheduled" state
  if (session.status !== 'scheduled') {
    return { ok: false, error: { code: 'invalid_request', message: `Only scheduled sessions can be rescheduled. This session is "${session.status}".` } };
  }

  // New time must be in the future
  if (newStart <= now) {
    return { ok: false, error: { code: 'invalid_request', message: '"new_datetime" must be in the future.' } };
  }

  const updated = { ...session, start: new_datetime };
  updateSession(updated);

  appendAction({
    action: 'reschedule_session',
    caller_id,
    role,
    session_id,
    old_start: session.start,
    new_start: new_datetime,
    timestamp: now.toISOString(),
  });

  return {
    ok: true,
    data: {
      session: {
        session_id: updated.session_id,
        student_id: updated.student_id,
        type: updated.type,
        mentor_name: updated.mentor_name,
        start: updated.start,
        duration_min: updated.duration_min,
        status: updated.status,
        summary: updated.summary_for_family || null,
      },
    },
  };
}
