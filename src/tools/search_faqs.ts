import { Role, ToolResponse, FAQ } from '../types';
import { getStore } from '../data/store';

/**
 * Simple relevance scorer: counts how many words from the query appear
 * in the question or answer (case-insensitive).
 */
function score(faq: FAQ, queryWords: string[]): number {
  const haystack = `${faq.question} ${faq.answer}`.toLowerCase();
  return queryWords.reduce((n, w) => n + (haystack.includes(w) ? 1 : 0), 0);
}

export function searchFaqs(caller_id: string, role: Role, args: Record<string, unknown>): ToolResponse {
  const { query } = args;

  if (typeof query !== 'string' || query.trim() === '') {
    return { ok: false, error: { code: 'invalid_request', message: '"query" is required.' } };
  }

  const { faqs } = getStore();
  const queryWords = query.trim().toLowerCase().split(/\s+/);

  // Internal FAQs are only visible to coaches
  const visible = faqs.filter(f => f.audience === 'all' || role === 'coach');

  // Score and filter to entries with at least one matching word
  const scored = visible
    .map(f => ({ faq: f, score: score(f, queryWords) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return {
    ok: true,
    data: {
      results: scored.map(x => ({
        faq_id: x.faq.faq_id,
        question: x.faq.question,
        answer: x.faq.answer,
        updated_at: x.faq.updated_at,
      })),
    },
  };
}
