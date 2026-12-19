import { Role, ToolResponse } from '../types';
import { canAccessStudent } from '../auth';
import { getStore, getNow, appendAction } from '../data/store';

let taskCounter = 0;

function nextTaskId(): string {
  taskCounter += 1;
  return `T-${String(taskCounter).padStart(4, '0')}`;
}

export function escalateToCoach(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const { student_id, reason, summary } = args;

  if (typeof student_id !== 'string' || student_id.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"student_id" is required.' } };
  }

  if (typeof reason !== 'string' || reason.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"reason" is required.' } };
  }

  if (typeof summary !== 'string' || summary.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"summary" is required.' } };
  }

  if (!canAccessStudent(caller_id, role, student_id)) {
    return { ok: false, error: { code: 'forbidden', message: 'You are not authorised to escalate for this student.' } };
  }

  const { students } = getStore();
  const student = students.find(s => s.student_id === student_id);
  // canAccessStudent already confirmed the student exists, so this will always be found
  const coach_id = student!.coach_id;

  const task_id = nextTaskId();

  appendAction({
    action: 'escalate_to_coach',
    caller_id,
    role,
    task_id,
    student_id,
    coach_id,
    reason,
    summary,
    timestamp: getNow().toISOString(),
  });

  return {
    ok: true,
    data: {
      task: {
        task_id,
        student_id,
        coach_id,
        reason,
      },
    },
  };
}
