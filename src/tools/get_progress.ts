import { Role, ToolResponse } from '../types';
import { canAccessStudent } from '../auth';
import { getStore } from '../data/store';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getProgress(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const { student_id, from, to } = args;

  if (typeof student_id !== 'string' || student_id.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"student_id" is required.' } };
  }

  if (from !== undefined && (typeof from !== 'string' || !ISO_DATE_RE.test(from))) {
    return { ok: false, error: { code: 'invalid_request', message: '"from" must be a date string in YYYY-MM-DD format.' } };
  }

  if (to !== undefined && (typeof to !== 'string' || !ISO_DATE_RE.test(to))) {
    return { ok: false, error: { code: 'invalid_request', message: '"to" must be a date string in YYYY-MM-DD format.' } };
  }

  if (!canAccessStudent(caller_id, role, student_id)) {
    return { ok: false, error: { code: 'forbidden', message: 'You are not authorised to view this student\'s progress.' } };
  }

  const { progressLogs } = getStore();

  let entries = progressLogs.filter(l => l.student_id === student_id);

  if (typeof from === 'string') {
    entries = entries.filter(l => l.date >= from);
  }

  if (typeof to === 'string') {
    entries = entries.filter(l => l.date <= to);
  }

  // Sort by date, earliest first
  entries.sort((a, b) => a.date.localeCompare(b.date));

  return {
    ok: true,
    data: {
      entries: entries.map(l => ({
        log_id: l.log_id,
        student_id: l.student_id,
        date: l.date,
        text: l.text,
      })),
    },
  };
}
