import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { Button, Icon, Spinner, Tooltip, useStyles2 } from '@grafana/ui';
import { AiProvider, DEFAULT_ADVICE_URL, hostOf, providerName } from '../ai';
import { normalizeBaseUrl } from '../lmstudio';
import { AiState } from './useAiAdvice';

export { useAiAdvice } from './useAiAdvice';
export type { AiRequest, AiState, AiStatus } from './useAiAdvice';

/** Splits the answer into bullet points (or paragraphs) for display. */
function toItems(text: string): string[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const bullets = lines.filter((l) => /^(-|\d+[.)])\s+/.test(l));
  if (bullets.length >= 2) {
    return bullets.map((l) => l.replace(/^(-|\d+[.)])\s+/, ''));
  }
  return lines;
}

interface Props {
  ai: AiState;
  provider: AiProvider;
  adviceUrl: string;
  lmStudioUrl: string;
  /** Fill the available height (side or inline layout). */
  fill?: boolean;
}

export function AiAdviceView({ ai, provider, adviceUrl, lmStudioUrl, fill }: Props) {
  const styles = useStyles2(getStyles);
  const name = providerName(provider);
  const claude = provider === 'claude';

  return (
    <section className={`${styles.box} ${fill ? styles.fill : ''}`} aria-label="AI advice" data-testid="ai-advice">
      <div className={styles.header}>
        <Icon name="ai" />
        <span className={styles.title}>AI advice</span>
        <span className={styles.spacer} />
        {ai.status !== 'loading' && (
          <Tooltip content={`Ask ${name} again`}>
            <Button size="sm" variant="secondary" fill="text" icon="sync" onClick={ai.retry} aria-label="Ask again" />
          </Tooltip>
        )}
      </div>

      <div className={styles.body}>
        {ai.status === 'loading' && (
          <div className={styles.muted}>
            <Spinner inline />{' '}
            {claude ? 'Asking Claude…' : 'Asking your local model in LM Studio… (the first answer can take a minute)'}
          </div>
        )}
        {ai.status === 'offline' && (
          <div data-testid="ai-offline" role="alert">
            <div className={styles.offline}>
              <Icon name="exclamation-triangle" /> AI offline
            </div>
            <div className={styles.muted}>
              {claude ? (
                <>{ai.error} </>
              ) : (
                <>
                  Could not reach LM Studio at {normalizeBaseUrl(lmStudioUrl)}. Start its server and turn on CORS, then
                  click <Icon name="sync" size="xs" />.{' '}
                </>
              )}
              Everything else in this panel still works.
            </div>
          </div>
        )}
        {ai.status === 'error' && (
          <div data-testid="ai-error" role="alert">
            <div className={styles.error}>
              <Icon name="exclamation-triangle" /> {ai.error}
            </div>
            <div className={styles.muted}>Everything else in this panel still works.</div>
          </div>
        )}
        {ai.status === 'ready' && ai.advice && ai.outdated && (
          <div className={styles.outdated} data-testid="ai-outdated">
            <Icon name="info-circle" size="sm" /> The numbers have changed since this advice.{' '}
            <Button size="sm" variant="secondary" fill="text" onClick={ai.retry}>
              Update advice
            </Button>
          </div>
        )}
        {ai.status === 'ready' && ai.advice && (
          <ul className={styles.list}>
            {toItems(ai.advice.text).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.note} data-testid="ai-source">
        {ai.status === 'ready' && ai.advice ? (
          <>
            Answered by <b>{providerName(ai.advice.provider)}</b> ({ai.advice.model})
            {ai.advice.cached ? ', a saved answer for the same numbers' : ''}.{' '}
          </>
        ) : (
          <>
            AI: <b>{name}</b> {claude ? `via ${hostOf(adviceUrl || DEFAULT_ADVICE_URL)}` : 'on this computer'}.{' '}
          </>
        )}
        Check advice before acting on it.
      </div>
    </section>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  outdated: css`
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: ${theme.spacing(0.5)};
    color: ${theme.colors.text.secondary};
    font-size: ${theme.typography.bodySmall.fontSize};
    margin-bottom: ${theme.spacing(0.5)};
  `,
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
