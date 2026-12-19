/**
 * Talks to LM Studio's local OpenAI-compatible server straight from the
 * browser. No API key is needed or sent: LM Studio runs on your own computer.
 */

export const DEFAULT_LM_STUDIO_URL = 'http://localhost:1234';

/** Thrown when LM Studio can't be reached (not running, wrong URL, or CORS off). */
export class AiOfflineError extends Error {
  constructor(message = 'AI offline') {
    super(message);
    this.name = 'AiOfflineError';
  }
}

const SYSTEM_PROMPT =
  'You help the team behind Toothcraft, a dental education app where students follow step-by-step ' +
  'tutorials to carve or draw a tooth. You get statistics for the steps of one tooth. ' +
  'In plain, friendly language, say which steps to improve first and how (for example clearer ' +
  'instructions, a short video or picture, splitting a long step, or a checkpoint). ' +
  'Focus on the steps marked PROBLEM. Answer with at most 5 short bullet points starting with "- ", ' +
  'each naming the step. No introduction, no headings, no tables.';

/** "http://localhost:1234/v1/" -> "http://localhost:1234" */
export function normalizeBaseUrl(url: string | undefined): string {
  const trimmed = (url || DEFAULT_LM_STUDIO_URL).trim().replace(/\/+$/, '');
  return trimmed.replace(/\/v1$/, '');
}

/** Removes hidden "thinking" and markdown decoration from a model's answer. */
export function cleanAiText(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^[\s\S]*<\/think>/i, '') // a thinking block whose opening tag was cut off
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[*•]\s+/gm, '- ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function request(url: string, init: RequestInit, timeoutMs: number, outerSignal?: AbortSignal): Promise<any> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  outerSignal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      if (outerSignal?.aborted) {
        throw err;
      }
      // Network error, refused connection, blocked by CORS, or timeout.
      throw new AiOfflineError();
    }
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = body?.error?.message ?? body?.error ?? '';
      } catch {
        // ignore: not JSON
      }
      throw new Error(`LM Studio answered with an error (${response.status})${detail ? `: ${detail}` : ''}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', abort);
  }
}

/** The ids of the chat models LM Studio offers (embedding models are left out). */
export async function listModels(baseUrl: string, signal?: AbortSignal): Promise<string[]> {
  const body = await request(`${normalizeBaseUrl(baseUrl)}/v1/models`, { method: 'GET' }, 4000, signal);
  const ids: string[] = Array.isArray(body?.data) ? body.data.map((m: { id?: unknown }) => String(m.id ?? '')) : [];
  return ids.filter((id) => id && !/embed/i.test(id));
}

export interface AdviceRequest {
  baseUrl: string;
  /** Model id from LM Studio. Empty = use the first chat model it offers. */
  model?: string;
  summary: string;
  signal?: AbortSignal;
}

export interface Advice {
  text: string;
  model: string;
}

/** Sends the numbers summary to LM Studio and returns its advice as plain text. */
export async function getAdvice({ baseUrl, model, summary, signal }: AdviceRequest): Promise<Advice> {
  const base = normalizeBaseUrl(baseUrl);
  // Checking the model list first is quick and tells us fast if LM Studio is offline.
  const models = await listModels(base, signal);
  const chosen = model?.trim() || models[0];
  if (!chosen) {
    throw new Error('LM Studio is running but has no chat model. Load a model in LM Studio first.');
  }

  const body = await request(
    `${base}/v1/chat/completions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: chosen,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: summary },
        ],
        temperature: 0.3,
        max_tokens: 600,
        stream: false,
      }),
    },
    // Local models can be slow, especially the first time a model loads.
    180000,
    signal
  );

  const text = cleanAiText(String(body?.choices?.[0]?.message?.content ?? ''));
  if (!text) {
    throw new Error('LM Studio returned an empty answer. Try again or pick another model.');
  }
  return { text, model: chosen };
}
