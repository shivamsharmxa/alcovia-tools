import { Request, Response } from 'express';
import { Role, ToolHandler } from '../types';

// Tool implementations — imported as they are built.
// Each is a plain function: (caller_id, role, args) => ToolResponse
import { listStudents } from '../tools/list_students';
import { getRoadmap } from '../tools/get_roadmap';
import { listSessions } from '../tools/list_sessions';
import { getProgress } from '../tools/get_progress';
import { searchFaqs } from '../tools/search_faqs';
import { rescheduleSession } from '../tools/reschedule_session';
import { escalateToCoach } from '../tools/escalate_to_coach';
import { logFeedback } from '../tools/log_feedback';

const TOOLS: Record<string, ToolHandler> = {
  list_students: listStudents,
  get_roadmap: getRoadmap,
  list_sessions: listSessions,
  get_progress: getProgress,
  search_faqs: searchFaqs,
  reschedule_session: rescheduleSession,
  escalate_to_coach: escalateToCoach,
  log_feedback: logFeedback,
};

export function toolDispatchHandler(req: Request, res: Response): void {
  const tool_name = req.params.tool_name;
  const handler = TOOLS[tool_name];

  if (!handler) {
    res.status(404).json({
      ok: false,
      error: { code: 'not_found', message: `Unknown tool: ${tool_name}` },
    });
    return;
  }

  // Validate the request envelope — these checks happen once, here.
  const { caller_id, role, args } = req.body ?? {};

  if (typeof caller_id !== 'string' || caller_id.trim() === '') {
    res.json({
      ok: false,
      error: { code: 'invalid_request', message: 'caller_id is required and must be a non-empty string.' },
    });
    return;
  }

  const validRoles: Role[] = ['teen', 'parent', 'coach'];
  if (!validRoles.includes(role)) {
    res.json({
      ok: false,
      error: { code: 'invalid_request', message: 'role must be "teen", "parent", or "coach".' },
    });
    return;
  }

  if (args === undefined || args === null || typeof args !== 'object' || Array.isArray(args)) {
    res.json({
      ok: false,
      error: { code: 'invalid_request', message: 'args must be a JSON object.' },
    });
    return;
  }

  const result = handler(caller_id.trim(), role as Role, args as Record<string, unknown>);
  res.json(result);
}
