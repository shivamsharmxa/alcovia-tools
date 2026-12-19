import { Role, ToolResponse } from '../types';
import { canAccessStudent } from '../auth';
import { getStore } from '../data/store';

export function getRoadmap(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const { student_id } = args;

  if (typeof student_id !== 'string' || student_id.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"student_id" is required.' } };
  }

  if (!canAccessStudent(caller_id, role, student_id)) {
    return { ok: false, error: { code: 'forbidden', message: 'You are not authorised to view this student\'s roadmap.' } };
  }

  const { roadmaps } = getStore();
  const roadmap = roadmaps.find(r => r.student_id === student_id);

  if (!roadmap) {
    return { ok: false, error: { code: 'not_found', message: `No roadmap found for student ${student_id}.` } };
  }

  return {
    ok: true,
    data: {
      student_id: roadmap.student_id,
      updated_at: roadmap.updated_at,
      goals: roadmap.goals,
    },
  };
}
