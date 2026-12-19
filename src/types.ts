// --- Domain types ---

export interface Student {
  student_id: string;
  name: string;
  grade: number;
  coach_id: string;
  parent_ids: string[];
  status: string;
  joined_on: string;
  phone: string; // never returned to callers
}

export interface Parent {
  parent_id: string;
  name: string;
  student_ids: string[];
  phone: string; // never returned to callers
  email: string; // never returned to callers
}

export interface Coach {
  coach_id: string;
  name: string;
  email: string; // never returned to callers
  student_ids: string[];
}

export interface Milestone {
  milestone_id: string;
  title: string;
  status: string;
  due_date: string;
}

export interface Goal {
  goal_id: string;
  title: string;
  milestones: Milestone[];
}

export interface Roadmap {
  student_id: string;
  updated_at: string;
  goals: Goal[];
}

export interface Session {
  session_id: string;
  student_id: string;
  mentor_id: string;
  mentor_name: string;
  type: string;
  start: string;
  duration_min: number;
  status: string;
  internal_note: string | null; // never returned to teen or parent
  summary_for_family: string | null;
}

export interface ProgressLog {
  log_id: string;
  student_id: string;
  date: string; // normalized to YYYY-MM-DD on load
  text: string;
  logged_by: string;
}

export interface FAQ {
  faq_id: string;
  question: string;
  answer: string;
  category: string;
  updated_at: string;
  audience: string; // "all" or "internal"
}

export interface Meta {
  now: string;
  timezone: string;
  note: string;
}

// --- Request / response types ---

export type Role = 'teen' | 'parent' | 'coach';

export interface ToolRequest {
  caller_id: string;
  role: Role;
  args: Record<string, unknown>;
}

export interface SuccessResponse {
  ok: true;
  data: Record<string, unknown>;
}

export interface ErrorResponse {
  ok: false;
  error: {
    code: 'forbidden' | 'not_found' | 'invalid_request' | 'needs_clarification';
    message: string;
  };
}

export type ToolResponse = SuccessResponse | ErrorResponse;

// --- Tool handler signature ---

export type ToolHandler = (
  caller_id: string,
  role: Role,
  args: Record<string, unknown>
) => ToolResponse;
