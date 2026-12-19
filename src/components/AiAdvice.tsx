import React, { useEffect, useState } from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { Button, Icon, Spinner, Tooltip, useStyles2 } from '@grafana/ui';
import { Advice, AiOfflineError, getAdvice, normalizeBaseUrl } from '../lmstudio';

export type AiStatus = 'loading' | 'ready' | 'offline' | 'error';

export interface AiState {
  status: AiStatus;
  advice?: Advice;
  error?: string;
  retry: () => void;
}

type AiResult = Omit<AiState, 'retry'>;

// Answers are kept while the page is open, so a dashboard refresh with the
// same numbers doesn't ask the model again.
const cache = new Map<string, Advice>();

/** Asks LM Studio for advice whenever the numbers summary changes. */
export function useAiAdvice(enabled: boolean, summary: string, baseUrl: string, model: string): AiState {
  // Finished answers (or failures), stored by the request they belong to.
  const [results, setResults] = useState<Record<string, AiResult>>({});
  const cacheKey = `${normalizeBaseUrl(baseUrl)}|${model}|${summary}`;
  const cached = cache.get(cacheKey);
  const result: AiResult = cached ? { status: 'ready', advice: cached } : (results[cacheKey] ?? { status: 'loading' });
  const needsRequest = enabled && Boolean(summary) && !cached && !results[cacheKey];

  useEffect(() => {
    if (!needsRequest) {
      return;
    }
    const controller = new AbortController();
    const finish = (r: AiResult) => setResults((prev) => ({ ...prev, [cacheKey]: r }));
    // Wait a moment so changing options quickly doesn't send many requests.
    const timer = setTimeout(() => {
      getAdvice({ baseUrl, model, summary, signal: controller.signal })
        .then((advice) => {
          cache.set(cacheKey, advice);
          finish({ status: 'ready', advice });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) {
            return;
          }
          if (err instanceof AiOfflineError) {
            finish({ status: 'offline' });
          } else {
            finish({ status: 'error', error: err instanceof Error ? err.message : String(err) });
          }
        });
    }, 800);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [needsRequest, cacheKey, baseUrl, model, summary]);

  return {
    ...result,
    // Forget the old answer; the effect above then asks again.
    retry: () => {
      cache.delete(cacheKey);
      setResults(({ [cacheKey]: _old, ...rest }) => rest);
    },
  };
}

/** Splits the answer into bullet points (or paragraphs) for display. */
function toItems(text: string): string[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^(-|\d+[.)])\s+/.test(l));
  if (bullets.length >= 2) {
    return bullets.map((l) => l.replace(/^(-|\d+[.)])\s+/, ''));
  }
  return lines;
}

interface Props {
  ai: AiState;
  lmStudioUrl: string;
  /** Fill the available height (side or inline layout). */
  fill?: boolean;
}

export function AiAdviceView({ ai, lmStudioUrl, fill }: Props) {
  const styles = useStyles2(getStyles);
  const base = normalizeBaseUrl(lmStudioUrl);

  return (
    <section className={`${styles.box} ${fill ? styles.fill : ''}`} aria-label="AI advice" data-testid="ai-advice">
      <div className={styles.header}>
        <Icon name="ai" />
        <span className={styles.title}>AI advice</span>
        {ai.status === 'ready' && ai.advice && <span className={styles.model}>{ai.advice.model}</span>}
        <span className={styles.spacer} />
        {ai.status !== 'loading' && (
          <Tooltip content="Ask LM Studio again">
            <Button size="sm" variant="secondary" fill="text" icon="sync" onClick={ai.retry} aria-label="Ask again" />
          </Tooltip>
        )}
      </div>

      <div className={styles.body}>
        {ai.status === 'loading' && (
          <div className={styles.muted}>
            <Spinner inline /> Asking your local model… (the first answer can take a minute)
          </div>
        )}
        {ai.status === 'offline' && (
          <div data-testid="ai-offline">
            <div className={styles.offline}>
              <Icon name="exclamation-triangle" /> AI offline
            </div>
            <div className={styles.muted}>
              Could not reach LM Studio at {base}. Start its server and turn on CORS, then click{' '}
              <Icon name="sync" size="xs" />. Everything else in this panel still works.
            </div>
          </div>
        )}
        {ai.status === 'error' && <div className={styles.error}>{ai.error}</div>}
        {ai.status === 'ready' && ai.advice && (
          <ul className={styles.list}>
            {toItems(ai.advice.text).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.note}>Advice from a local AI model. Check it before acting on it.</div>
    </section>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  box: css`
    display: flex;
    flex-direction: column;
    min-height: 0;
    border: 1px solid ${theme.colors.border.weak};
    border-radius: ${theme.shape.radius.default};
    background: ${theme.colors.background.secondary};
  `,
  fill: css`
    flex: 1;
  `,
  header: css`
    display: flex;
    align-items: center;
    gap: ${theme.spacing(1)};
    padding: ${theme.spacing(0.5, 1)};
    border-bottom: 1px solid ${theme.colors.border.weak};
  `,
  title: css`
    font-weight: ${theme.typography.fontWeightMedium};
  `,
  model: css`
    color: ${theme.colors.text.secondary};
    font-size: ${theme.typography.bodySmall.fontSize};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,
  spacer: css`
    flex: 1;
  `,
  body: css`
    padding: ${theme.spacing(1)};
    overflow-y: auto;
    min-height: 0;
    flex: 1;
  `,
  list: css`
    margin: 0;
    padding-left: ${theme.spacing(2)};
    li {
      margin-bottom: ${theme.spacing(0.75)};
      line-height: 1.4;
    }
  `,
  muted: css`
    color: ${theme.colors.text.secondary};
  `,
  offline: css`
    font-weight: ${theme.typography.fontWeightMedium};
    color: ${theme.colors.warning.text};
    margin-bottom: ${theme.spacing(0.5)};
  `,
  error: css`
    color: ${theme.colors.error.text};
  `,
  note: css`
    padding: ${theme.spacing(0.5, 1)};
    font-size: ${theme.typography.bodySmall.fontSize};
    color: ${theme.colors.text.secondary};
    border-top: 1px solid ${theme.colors.border.weak};
  `,
});
