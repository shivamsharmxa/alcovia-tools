import * as fs from 'fs';
import * as path from 'path';
import {
  Student, Parent, Coach, Roadmap, Session,
  ProgressLog, FAQ, Meta,
} from '../types';

const DATA_DIR = path.resolve(__dirname, '../../data');

function readJson<T>(filename: string): T {
  const content = fs.readFileSync(path.join(DATA_DIR, filename), 'utf-8');
  return JSON.parse(content) as T;
}

/**
 * Normalize DD/MM/YYYY -> YYYY-MM-DD.
 * ISO dates (YYYY-MM-DD) pass through unchanged.
 */
function normalizeDate(date: string): string {
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(date)) {
    const [day, month, year] = date.split('/');
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  return date;
}

export interface LoadedData {
  students: Student[];
  parents: Parent[];
  coaches: Coach[];
  roadmaps: Roadmap[];
  sessions: Session[];
  progressLogs: ProgressLog[];
  faqs: FAQ[];
  meta: Meta;
}

export function loadData(): LoadedData {
  // Students: trim names (ST011 has a leading space)
  const students = readJson<Student[]>('students.json').map(s => ({
    ...s,
    name: s.name.trim(),
  }));

  const parents = readJson<Parent[]>('parents.json');
  const coaches = readJson<Coach[]>('coaches.json');
  const roadmaps = readJson<Roadmap[]>('roadmaps.json');
  const faqs = readJson<FAQ[]>('faqs.json');
  const meta = readJson<Meta>('meta.json');

  // Sessions: deduplicate by session_id (keep first occurrence).
  // S057 appears twice in the source file.
  const rawSessions = readJson<Session[]>('sessions.json');
  const seenIds = new Set<string>();
  const sessions = rawSessions.filter(s => {
    if (seenIds.has(s.session_id)) return false;
    seenIds.add(s.session_id);
    return true;
  });

  // Progress logs:
  //   - normalize student_id to uppercase (L010 has "st003")
  //   - normalize dates from DD/MM/YYYY to YYYY-MM-DD (L006, L023, L042)
  const progressLogs = readJson<ProgressLog[]>('progress_logs.json').map(log => ({
    ...log,
    student_id: log.student_id.toUpperCase(),
    date: normalizeDate(log.date),
  }));

  return { students, parents, coaches, roadmaps, sessions, progressLogs, faqs, meta };
}
