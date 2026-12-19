import { Role } from './types';
import { getStore } from './data/store';

/**
 * Returns every student_id the caller is authorized to act for.
 * Returns null if the caller_id does not exist in the data for the given role.
 *
 * Rules:
 *   teen   -> only their own student record
 *   parent -> every student in their student_ids list
 *   coach  -> every student in their student_ids list
 */
export function getAuthorizedStudentIds(caller_id: string, role: Role): string[] | null {
  const { students, parents, coaches } = getStore();

  switch (role) {
    case 'teen': {
      const student = students.find(s => s.student_id === caller_id);
      if (!student) return null;
      return [student.student_id];
    }
    case 'parent': {
      const parent = parents.find(p => p.parent_id === caller_id);
      if (!parent) return null;
      return parent.student_ids;
    }
    case 'coach': {
      const coach = coaches.find(c => c.coach_id === caller_id);
      if (!coach) return null;
      return coach.student_ids;
    }
  }
}

/**
 * Returns true if the caller may access data for the given student.
 */
export function canAccessStudent(caller_id: string, role: Role, student_id: string): boolean {
  const ids = getAuthorizedStudentIds(caller_id, role);
  if (!ids) return false;
  return ids.includes(student_id);
}
