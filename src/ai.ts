/** What the AI section needs, whichever AI answers. */

export type AiProvider = 'claude' | 'lmstudio';

/** Claude, through the Toothcraft website's own server (the Anthropic key stays on that server). */
export const DEFAULT_ADVICE_URL = 'https://toothcraftx.vercel.app/api/advice';

export interface Advice {
  text: string;
  provider: AiProvider;
  /** The model that wrote the answer, e.g. claude-haiku-5-5. */
  model: string;
  /** True when the server gave back an answer it saved earlier for the same numbers. */
  cached?: boolean;
}

/** Thrown when the AI can't be reached at all (offline, wrong URL, or blocked by CORS). */
export class AiOfflineError extends Error {
  constructor(message = 'AI offline') {
    super(message);
    this.name = 'AiOfflineError';
  }
}

export function providerName(provider: AiProvider): string {
  return provider === 'lmstudio' ? 'LM Studio' : 'Claude';
}

/** "https://toothcraftx.vercel.app/api/advice" -> "toothcraftx.vercel.app" (for messages) */
export function hostOf(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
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
