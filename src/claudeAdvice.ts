/**
 * Asks Claude for advice through the Toothcraft website's /api/advice endpoint.
 * The panel sends only the step numbers. No API key is in the panel: the key
 * lives on the website's server, which also limits how often anyone may ask.
 */
import { StepStat } from './analysis';
import { Advice, AiOfflineError, cleanAiText, DEFAULT_ADVICE_URL, hostOf } from './ai';

/** The endpoint accepts only ids made of a-z, 0-9 and "-". "Maxillary central incisor" -> "maxillary-central-incisor" */
export function toId(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/, '') || 'unknown'
  );
}

/** One tooth's steps in the shape /api/advice (and /api/stats) uses. */
export function toAdviceSteps(steps: StepStat[]) {
  const whole = (x: number) => Math.max(0, Math.round(x));
  const rate = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : null);
  return steps.map((s) => ({
    tooth: toId(s.tooth),
    step: s.step,
    step_id: toId(s.name),
    started: whole(s.started),
    finished: whole(s.finished),
    quit: whole(s.quit),
    left: whole(s.left),
    finish_rate: rate(s.finishRate),
    quit_rate: rate(s.quitRate),
    avg_minutes: s.avgMinutes === null || !Number.isFinite(s.avgMinutes) ? null : Math.max(0, s.avgMinutes),
  }));
}

export interface ClaudeRequest {
  url?: string;
  steps: StepStat[];
  signal?: AbortSignal;
}

/** What the server says when it refuses, in words a person can act on. */
function describeStatus(status: number, serverMessage: string, host: string): string {
  if (status === 429) {
    return `${serverMessage || 'Too many AI questions for now. Try again later'}.`;
  }
  if (status === 404) {
    return `No advice service at ${host} (404). Check the "Advice URL" option.`;
  }
  const base = serverMessage || `the server answered ${status}`;
  return `Claude advice failed: ${base}.${status >= 500 ? ' Try again in a minute.' : ''}`;
}

export async function getClaudeAdvice({ url, steps, signal }: ClaudeRequest): Promise<Advice> {
  const target = url?.trim() || DEFAULT_ADVICE_URL;
  const host = hostOf(target);
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, 60000);
  try {
    let response: Response;
    try {
      response = await fetch(target, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ steps: toAdviceSteps(steps), lang: 'en' }),
        signal: controller.signal,
      });
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
      throw new AiOfflineError(
        `Could not reach the Claude advice service at ${host}. Check your internet connection or the "Advice URL" option.`
      );
    }

    let body: any = null;
    try {
      body = await response.json();
    } catch {
      // not JSON: handled below
    }
    if (!response.ok) {
      const message = typeof body?.error === 'string' ? body.error.replace(/\.$/, '') : '';
      throw new Error(describeStatus(response.status, message, host));
    }
    const text = typeof body?.advice === 'string' ? cleanAiText(body.advice) : '';
    if (!text) {
      throw new Error(`The advice service at ${host} sent an answer without advice. Check the "Advice URL" option.`);
    }
    return { text, provider: 'claude', model: String(body.model || 'Claude'), cached: Boolean(body.cached) };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
