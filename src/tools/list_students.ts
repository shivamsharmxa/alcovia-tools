import { Role, ToolResponse } from '../types';
import { getAuthorizedStudentIds } from '../auth';
import { getStore } from '../data/store';

export function listStudents(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const authorizedIds = getAuthorizedStudentIds(caller_id, role);
  if (!authorizedIds) {
    return { ok: false, error: { code: 'forbidden', message: 'Caller identity not recognised.' } };
  }

  const nameFilter = args.name;
  if (nameFilter !== undefined && typeof nameFilter !== 'string') {
    return { ok: false, error: { code: 'invalid_request', message: '"name" must be a string.' } };
  }

  const { students } = getStore();

  let results = students.filter(s => authorizedIds.includes(s.student_id));

  if (typeof nameFilter === 'string' && nameFilter.trim() !== '') {
    const q = nameFilter.trim().toLowerCase();
    results = results.filter(s => s.name.toLowerCase().includes(q));
  }

  return {
    ok: true,
    data: {
      students: results.map(s => ({
        student_id: s.student_id,
        name: s.name,
        grade: s.grade,
        coach_id: s.coach_id,
        status: s.status,
      })),
    },
  };
}
