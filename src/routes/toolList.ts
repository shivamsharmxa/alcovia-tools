import { Request, Response } from 'express';

// Tool definitions are written for a model reader:
// each description explains when to call the tool, what to pass, and what errors mean.
const TOOL_LIST = [
  {
    name: 'list_students',
    description:
      'Returns the students this caller is allowed to act for. ' +
      'A teen always gets only themselves. A parent gets their own children. ' +
      'A coach gets all students assigned to them. ' +
      'Pass an optional "name" string to filter by student name (case-insensitive, partial match). ' +
      'Returns an empty list if no students match — never returns students the caller cannot see.',
    args_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Optional partial name filter (case-insensitive).' },
      },
      required: [],
    },
  },
  {
    name: 'get_roadmap',
    description:
      'Returns the goals and milestones for a student. ' +
      'Each milestone has a title, status (done / in_progress / not_started) and a due date. ' +
      'Returns not_found if no roadmap exists for the student. ' +
      'Returns forbidden if the caller is not authorised to view this student.',
    args_schema: {
      type: 'object',
      properties: {
        student_id: { type: 'string', description: 'The ID of the student whose roadmap to retrieve.' },
      },
      required: ['student_id'],
    },
  },
  {
    name: 'list_sessions',
    description:
      'Returns sessions for a student. ' +
      'Filter by status: "upcoming" (start time is in the future), "past" (start time is in the past), or omit for all. ' +
      'Sessions are sorted by start time, earliest first. ' +
      'Internal mentor notes are never included in the response. ' +
      'Returns forbidden if the caller cannot see this student.',
    args_schema: {
      type: 'object',
      properties: {
        student_id: { type: 'string', description: 'The student whose sessions to list.' },
        status: {
          type: 'string',
          enum: ['upcoming', 'past'],
          description: 'Optional. "upcoming" for future sessions, "past" for completed or past sessions.',
        },
      },
      required: ['student_id'],
    },
  },
  {
    name: 'get_progress',
    description:
      'Returns progress log entries for a student, optionally filtered by date range. ' +
      '"from" and "to" are ISO date strings (YYYY-MM-DD) and are both inclusive. ' +
      'If omitted, all entries are returned. Entries are sorted by date, earliest first. ' +
      'Returns forbidden if the caller cannot see this student.',
    args_schema: {
      type: 'object',
      properties: {
        student_id: { type: 'string', description: 'The student whose progress to retrieve.' },
        from: { type: 'string', description: 'Optional start date, inclusive (YYYY-MM-DD).' },
        to: { type: 'string', description: 'Optional end date, inclusive (YYYY-MM-DD).' },
      },
      required: ['student_id'],
    },
  },
  {
    name: 'search_faqs',
    description:
      'Searches FAQ entries that answer the given query. ' +
      'Returns the best-matching entries, most relevant first. ' +
      'Internal FAQs are only shown to coaches. ' +
      'If no entries match, returns an empty results list.',
    args_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The question or topic to search for.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'reschedule_session',
    description:
      'Moves a scheduled session to a new date and time. ' +
      'Only upcoming sessions with status "scheduled" can be rescheduled. ' +
      'The new_datetime must be in the future. ' +
      'Returns forbidden if the caller is not authorised for the student this session belongs to. ' +
      'Returns invalid_request if the session has already started, is completed, or is cancelled. ' +
      'On success, returns the updated session.',
    args_schema: {
      type: 'object',
      properties: {
        session_id: { type: 'string', description: 'The ID of the session to reschedule.' },
        new_datetime: {
          type: 'string',
          description: 'The new start time as an ISO 8601 string with timezone offset (e.g. "2026-12-28T17:30:00+05:30").',
        },
      },
      required: ['session_id', 'new_datetime'],
    },
  },
  {
    name: 'escalate_to_coach',
    description:
      'Creates a task for the student\'s assigned coach. ' +
      'Use this when the user has a request that needs human follow-up: changing a mentor, ' +
      'adjusting session times, or anything else outside what the assistant can resolve directly. ' +
      '"reason" is a short label (e.g. "mentor_change", "session_timing", "general"). ' +
      '"summary" is a plain-English description the coach will read. ' +
      'Returns forbidden if the caller cannot act for this student.',
    args_schema: {
      type: 'object',
      properties: {
        student_id: { type: 'string', description: 'The student this escalation is about.' },
        reason: { type: 'string', description: 'A short label for the type of escalation.' },
        summary: { type: 'string', description: 'A plain-English description for the coach to read.' },
      },
      required: ['student_id', 'reason', 'summary'],
    },
  },
  {
    name: 'log_feedback',
    description:
      'Records feedback or a complaint from a teen or parent about their experience. ' +
      'The text is stored and reviewed by the team. ' +
      '"student_id" identifies whose experience the feedback is about. ' +
      'Returns forbidden if the caller is not authorised for this student.',
    args_schema: {
      type: 'object',
      properties: {
        student_id: { type: 'string', description: 'The student this feedback is about.' },
        text: { type: 'string', description: 'The feedback or complaint text.' },
      },
      required: ['student_id', 'text'],
    },
  },
];

export function toolListHandler(_req: Request, res: Response): void {
  res.json({ ok: true, data: { tools: TOOL_LIST } });
}
