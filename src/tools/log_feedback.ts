import { Role, ToolResponse } from '../types';
import { canAccessStudent } from '../auth';
import { getNow, appendAction } from '../data/store';

let feedbackCounter = 0;

function nextFeedbackId(): string {
  feedbackCounter += 1;
  return `FB-${String(feedbackCounter).padStart(4, '0')}`;
}

export function logFeedback(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const { student_id, text } = args;

  if (typeof student_id !== 'string' || student_id.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"student_id" is required.' } };
  }

  if (typeof text !== 'string' || text.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"text" is required.' } };
  }

  if (!canAccessStudent(caller_id, role, student_id)) {
    return { ok: false, error: { code: 'forbidden', message: 'You are not authorised to log feedback for this student.' } };
  }

  const feedback_id = nextFeedbackId();

  appendAction({
    action: 'log_feedback',
    caller_id,
    role,
    feedback_id,
    student_id,
    text,
    timestamp: getNow().toISOString(),
  });

  return {
    ok: true,
    data: {
      feedback: {
        feedback_id,
        student_id,
      },
    },
  };
}
