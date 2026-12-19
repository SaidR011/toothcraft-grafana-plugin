import React, { useState } from 'react';
import { TimeRange } from '@grafana/data';
import { Button, Tooltip } from '@grafana/ui';
import { ToothAnalysis } from '../analysis';
import { downloadReport, ReportAdvice } from '../report';
import { AiState } from './useAiAdvice';

interface Props {
  analysis: ToothAnalysis;
  ai: AiState;
  /** The "Show AI advice" option. */
  showAi: boolean;
  /** The AI section is shown (and so has been asked), not hidden behind the "AI advice" button. */
  aiOnScreen: boolean;
  timeRange: TimeRange;
  compact: boolean;
}

/** What the report says about the AI advice: the advice on screen, or why there is none. */
export function reportAdvice(ai: AiState, showAi: boolean, aiOnScreen: boolean): ReportAdvice {
  if (!showAi) {
    return { missing: 'AI advice is turned off in the panel options ("Show AI advice").' };
  }
  if (ai.status === 'ready' && ai.advice) {
    return { advice: ai.advice, outdated: ai.outdated };
  }
  if (!aiOnScreen) {
    return { missing: 'The AI advice was not asked for yet. Click "AI advice" in the panel, then export again.' };
  }
  if (ai.status === 'loading') {
    return { missing: 'The AI advice was still loading. Export again in a moment to include it.' };
  }
  return { missing: `The AI advice was not available: ${ai.error ?? 'unknown error'}` };
}

function formatRange(range: TimeRange): string {
  const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day(range.from.toDate())} - ${day(range.to.toDate())}`;
}

/** "Export report": downloads a PDF with the tooth's steps, problem steps and AI advice. */
export function ExportButton({ analysis, ai, showAi, aiOnScreen, timeRange, compact }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const onClick = async () => {
    setBusy(true);
    setError('');
    try {
      await downloadReport({ analysis, ai: reportAdvice(ai, showAi, aiOnScreen), range: formatRange(timeRange) });
    } catch (err) {
      setError(`Could not make the PDF: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Tooltip content={error || `Download a PDF report for ${analysis.tooth}`}>
      <Button
        size="sm"
        variant={error ? 'destructive' : 'secondary'}
        icon={busy ? 'spinner' : 'download-alt'}
        disabled={busy}
        onClick={onClick}
        aria-label="Export report"
        data-testid="export-report"
      >
        {compact ? undefined : 'Export report'}
      </Button>
    </Tooltip>
  );
}
