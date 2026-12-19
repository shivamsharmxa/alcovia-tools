import * as fs from 'fs';
import * as path from 'path';
import { LoadedData, loadData } from './loader';
import { Session } from '../types';

const ACTIONS_LOG_PATH = path.resolve(__dirname, '../../actions_log.jsonl');

// In-memory state. Mutated by action tools, restored by POST /reset.
let store: LoadedData = loadData();

export function getStore(): LoadedData {
  return store;
}

/**
 * Returns the "current time" for all comparisons.
 * Uses meta.now — never the system clock.
 */
export function getNow(): Date {
  return new Date(store.meta.now);
}

/**
 * Replace a session in the in-memory store (used by reschedule_session).
 */
export function updateSession(updated: Session): void {
  const idx = store.sessions.findIndex(s => s.session_id === updated.session_id);
  if (idx !== -1) {
    store.sessions[idx] = updated;
  }
}

/**
 * Append one entry to the append-only actions log.
 */
export function appendAction(entry: Record<string, unknown>): void {
  const line = JSON.stringify(entry) + '\n';
  fs.appendFileSync(ACTIONS_LOG_PATH, line, 'utf-8');
}

/**
 * Restore the original dataset and clear the action log.
 * Called by POST /reset.
 */
export function resetStore(): void {
  store = loadData();
  fs.writeFileSync(ACTIONS_LOG_PATH, '', 'utf-8');
}
