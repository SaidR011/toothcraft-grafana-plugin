/**
 * Asking the AI for advice (no drawing here: that is AiAdvice.tsx).
 */
import { useEffect, useState } from 'react';
import { Advice, AiOfflineError, AiProvider } from '../ai';
import { StepStat } from '../analysis';
import { getClaudeAdvice } from '../claudeAdvice';
import { getAdvice, normalizeBaseUrl } from '../lmstudio';

export type AiStatus = 'loading' | 'ready' | 'offline' | 'error';

export interface AiState {
  status: AiStatus;
  advice?: Advice;
  error?: string;
  /** The advice shown is for older numbers (they changed since, e.g. by a live update). */
  outdated?: boolean;
  retry: () => void;
}

type AiResult = Omit<AiState, 'retry' | 'outdated'>;

/** Everything needed to ask one AI about one tooth. */
export interface AiRequest {
  provider: AiProvider;
  /** The tooth the numbers are about. */
  tooth: string;
  /** The numbers as text (for LM Studio, and to recognise the same question again). */
  summary: string;
  /** The same numbers as data (for the Claude endpoint). */
  steps: StepStat[];
  adviceUrl: string;
  lmStudioUrl: string;
  lmStudioModel: string;
}

// Answers are kept while the page is open, so a dashboard refresh with the
// same numbers doesn't ask the AI again.
const cache = new Map<string, Advice>();
// The newest answer for each AI + tooth, whatever the numbers were.
const lastAnswer = new Map<string, Advice>();

/** Which AI, asked about which tooth (without the numbers). */
function topicOf(r: AiRequest): string {
  return r.provider === 'claude'
    ? `claude|${r.adviceUrl}|${r.tooth}`
    : `lmstudio|${normalizeBaseUrl(r.lmStudioUrl)}|${r.lmStudioModel}|${r.tooth}`;
}

/** Which AI, asked about exactly these numbers. */
function keyOf(r: AiRequest): string {
  return `${topicOf(r)}|${r.summary}`;
}

function ask(r: AiRequest, signal: AbortSignal): Promise<Advice> {
  return r.provider === 'claude'
    ? getClaudeAdvice({ url: r.adviceUrl, steps: r.steps, signal })
    : getAdvice({ baseUrl: r.lmStudioUrl, model: r.lmStudioModel, summary: r.summary, signal });
}

/**
 * Asks the chosen AI for advice (only while `enabled`). Pass a memoized `request`.
 *
 * It asks by itself only when there is no answer yet for this AI and tooth. When the numbers
 * change later (a live update, a new time range), the last answer stays on screen, marked
 * `outdated`, until the user clicks "Update advice": live dashboards change every few seconds,
 * and asking each time would use up the advice service's hourly limit.
 */
export function useAiAdvice(enabled: boolean, request: AiRequest): AiState {
  // Finished answers (or failures), stored by the question they belong to.
  const [results, setResults] = useState<Record<string, AiResult>>({});
  const cacheKey = keyOf(request);
  const topic = topicOf(request);
  const cached = cache.get(cacheKey);
  const own: AiResult | undefined = cached ? { status: 'ready', advice: cached } : results[cacheKey];
  const older = own ? undefined : lastAnswer.get(topic);
  const result: AiResult = own ?? (older ? { status: 'ready', advice: older } : { status: 'loading' });
  const needsRequest = enabled && Boolean(request.summary) && !own && !older;

  useEffect(() => {
    if (!needsRequest) {
      return;
    }
    const controller = new AbortController();
    const finish = (r: AiResult) => setResults((prev) => ({ ...prev, [cacheKey]: r }));
    // Wait a moment so changing options quickly doesn't send many requests.
    const timer = setTimeout(() => {
      ask(request, controller.signal)
        .then((advice) => {
          cache.set(cacheKey, advice);
          lastAnswer.set(topic, advice);
          finish({ status: 'ready', advice });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) {
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          finish({ status: err instanceof AiOfflineError ? 'offline' : 'error', error: message });
        });
    }, 800);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [needsRequest, cacheKey, topic, request]);

  return {
    ...result,
    outdated: Boolean(older),
    // Forget the old answer; the effect above then asks again (for the current numbers).
    retry: () => {
      cache.delete(cacheKey);
      lastAnswer.delete(topic);
      setResults(({ [cacheKey]: _old, ...rest }) => rest);
    },
  };
}
