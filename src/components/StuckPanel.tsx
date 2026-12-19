import React, { useMemo, useState } from 'react';
import { css, cx } from '@emotion/css';
import { colorManipulator, GrafanaTheme2, LoadingState, PanelProps } from '@grafana/data';
import { Button, Combobox, Icon, IconButton, Modal, Tooltip, useStyles2, useTheme2 } from '@grafana/ui';
import { StuckOptions } from 'types';
import {
  analyseTooth,
  buildAiSummary,
  explainRule,
  formatMinutes,
  formatPercent,
  formatRatio,
  listTeeth,
  readSteps,
  sameTooth,
  StepAnalysis,
  ToothAnalysis,
} from '../analysis';
import { StepDetails } from './StepDetails';
import { AiAdviceView, AiRequest, useAiAdvice } from './AiAdvice';
import { LiveBadge } from './LiveBadge';
import { Credit } from './Credit';
import { AiProvider, DEFAULT_ADVICE_URL } from '../ai';
import { ExportButton } from './ExportButton';

interface Props extends PanelProps<StuckOptions> {}

/** Picks the layout from the panel's size, so it works small and large. */
function layoutFor(width: number, height: number, showAi: boolean) {
  const compact = width < 520;
  const aiSide = showAi && width >= 820 && height >= 260;
  const aiBelow = showAi && !aiSide && height >= 480;
  return { compact, aiSide, aiBelow, aiButton: showAi && !aiSide && !aiBelow };
}

export const StuckPanel: React.FC<Props> = ({ options, data, width, height, timeRange }) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const [pickedTooth, setPickedTooth] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [openStep, setOpenStep] = useState<number | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  const steps = useMemo(() => readSteps(data.series), [data.series]);
  const teeth = useMemo(() => listTeeth(steps), [steps]);

  // The tooth from the panel options wins; otherwise the one picked in the panel.
  const fixedTooth = options.tooth ? teeth.find((t) => sameTooth(t, options.tooth)) : undefined;
  const tooth = fixedTooth ?? teeth.find((t) => t === pickedTooth) ?? teeth[0] ?? '';
  const missingTooth = Boolean(options.tooth) && !fixedTooth && teeth.length > 0;

  const analysis = useMemo(() => analyseTooth(steps, tooth, options.threshold), [steps, tooth, options.threshold]);
  const summary = useMemo(() => (analysis.steps.length ? buildAiSummary(analysis) : ''), [analysis]);
  const provider: AiProvider = options.aiProvider === 'lmstudio' ? 'lmstudio' : 'claude';
  const adviceUrl = options.adviceUrl?.trim() || DEFAULT_ADVICE_URL;
  const aiRequest = useMemo<AiRequest>(
    () => ({
      provider,
      tooth: analysis.tooth,
      summary,
      steps: analysis.steps,
      adviceUrl,
      lmStudioUrl: options.lmStudioUrl,
      lmStudioModel: options.lmStudioModel ?? '',
    }),
    [provider, analysis.tooth, summary, analysis.steps, adviceUrl, options.lmStudioUrl, options.lmStudioModel]
  );

  const highlight = theme.visualization.getColorByName(options.highlightColor || 'orange');
  const layout = layoutFor(width, height, options.showAi);
  // Ask only while the advice is on screen (in small panels: once the AI button is clicked).
  const ai = useAiAdvice(options.showAi && (layout.aiSide || layout.aiBelow || aiModalOpen), aiRequest);

  // Small "Live" badge: green when new events update this panel by themselves.
  const live = (
    <LiveBadge streaming={data.state === LoadingState.Streaming} dataVersion={data.series} compact={width < 360} />
  );

  // Always at the bottom and always whole: the rest of the panel gets the space that is left.
  const credit = <Credit width={width} height={height} />;

  if (!analysis.steps.length) {
    return (
      <div className={cx(styles.wrapper, css({ width, height }))}>
        <div className={styles.body}>
          <div className={styles.empty}>
            <Icon name="info-circle" size="lg" />
            <div>
              No step data. Use the <b>Toothcraft</b> data source with <b>Show: Step funnel</b>.
            </div>
          </div>
        </div>
        {credit}
      </div>
    );
  }

  const aiView = (fill: boolean) => (
    <AiAdviceView ai={ai} provider={provider} adviceUrl={adviceUrl} lmStudioUrl={options.lmStudioUrl} fill={fill} />
  );

  return (
    <div className={cx(styles.wrapper, css({ width, height }))}>
      <div className={styles.body}>
        <div className={styles.header}>
          {fixedTooth || teeth.length < 2 ? (
            <span className={styles.toothName}>{analysis.tooth}</span>
          ) : (
            <div className={styles.picker}>
              <Combobox<string>
                aria-label="Tooth"
                options={teeth.map((t) => ({ label: t, value: t }))}
                value={tooth}
                width={layout.compact ? 20 : 30}
                onChange={(o) => o && setPickedTooth(o.value)}
              />
            </div>
          )}
          <span
            className={cx(styles.summary, analysis.problemCount > 0 && css({ color: highlight }))}
            data-testid="problem-count"
          >
            {analysis.problemCount === 0
              ? 'No problem steps'
              : `${analysis.problemCount} problem step${analysis.problemCount > 1 ? 's' : ''}`}
            {!layout.compact && ` of ${analysis.steps.length}`}
          </span>
          <span className={styles.spacer} />
          {live}
          <ExportButton
            analysis={analysis}
            ai={ai}
            showAi={options.showAi}
            aiOnScreen={layout.aiSide || layout.aiBelow || aiModalOpen}
            timeRange={timeRange}
            compact={layout.compact}
          />
          {layout.aiButton && (
            <Button size="sm" variant="secondary" icon="ai" onClick={() => setAiModalOpen(true)}>
              {layout.compact ? 'AI' : 'AI advice'}
            </Button>
          )}
          <IconButton
            name={showHelp ? 'times' : 'question-circle'}
            tooltip={showHelp ? 'Hide explanation' : 'How are problem steps decided?'}
            onClick={() => setShowHelp(!showHelp)}
          />
        </div>

        {showHelp && (
          <div className={styles.help} data-testid="rule-explanation">
            {explainRule(analysis.threshold)}
          </div>
        )}
        {missingTooth && (
          <div className={styles.warning}>
            No data for &quot;{options.tooth}&quot;, showing {analysis.tooth} instead.
          </div>
        )}

        <div className={cx(styles.main, layout.aiSide && styles.mainSide)}>
          <div className={styles.listArea}>
            {!layout.compact && (
              <div className={cx(styles.row, styles.columns)} aria-hidden>
                <span>Step</span>
                <span>Finish rate</span>
                <span>Quit rate</span>
                <span>Avg time</span>
              </div>
            )}
            <div className={styles.list} role="list">
              {analysis.steps.map((s, i) => (
                <StepRow
                  key={`${s.tooth}-${s.step}`}
                  step={s}
                  analysis={analysis}
                  compact={layout.compact}
                  highlight={highlight}
                  onOpen={() => setOpenStep(i)}
                />
              ))}
            </div>
            {!layout.compact && (
              <div className={styles.legend}>
                <span className={styles.legendMark} /> tooth average · hover a step for details, click to open it
              </div>
            )}
          </div>
          {layout.aiSide && <div className={styles.aiSide}>{aiView(true)}</div>}
        </div>

        {layout.aiBelow && <div className={styles.aiBelow}>{aiView(true)}</div>}
      </div>
      {credit}

      {openStep !== null && (
        <StepDetails analysis={analysis} index={openStep} onChange={setOpenStep} onClose={() => setOpenStep(null)} />
      )}
      {aiModalOpen && (
        <Modal isOpen title={`AI advice: ${analysis.tooth}`} onDismiss={() => setAiModalOpen(false)}>
          {aiView(false)}
        </Modal>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * One step
 * ------------------------------------------------------------------------- */

interface RowProps {
  step: StepAnalysis;
  analysis: ToothAnalysis;
  compact: boolean;
  highlight: string;
  onOpen: () => void;
}

function StepRow({ step, analysis, compact, highlight, onOpen }: RowProps) {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const green = theme.visualization.getColorByName('green');
  const red = theme.visualization.getColorByName('red');
  const blue = theme.visualization.getColorByName('blue');

  // Scales: quit rate and time are drawn relative to the largest value of the tooth.
  const quitMax = Math.max(analysis.maxQuitRate, analysis.avgQuitRate * analysis.threshold) * 1.1 || 1;
  const minutesMax = Math.max(analysis.maxMinutes, (analysis.avgMinutes ?? 0) * analysis.threshold) * 1.05 || 1;

  const problemStyle = step.isProblem
    ? css({
        background: colorManipulator.alpha(highlight, 0.14),
        borderLeftColor: highlight,
      })
    : undefined;

  const badges = (
    <>
      {step.quitProblem && (
        <span className={styles.badge} style={{ background: highlight }}>
          Quits
        </span>
      )}
      {step.timeProblem && (
        <span className={styles.badge} style={{ background: highlight }}>
          Slow
        </span>
      )}
    </>
  );

  const tooltip = (
    <div className={styles.tooltip}>
      <div className={styles.tooltipTitle}>
        Step {step.step}: {step.name}
      </div>
      <div>
        Started {step.started} · Finished {step.finished} · Quit {step.quit} · Left {step.left}
      </div>
      <div>
        Finish {formatPercent(step.finishRate)} · Quit {formatPercent(step.quitRate)}
        {step.quitRatio !== null && ` (${formatRatio(step.quitRatio)} avg)`} · {formatMinutes(step.avgMinutes)}
        {step.timeRatio !== null && ` (${formatRatio(step.timeRatio)} avg)`}
      </div>
      {step.reasons.map((r) => (
        <div key={r} className={styles.tooltipReason}>
          ⚠ {r}
        </div>
      ))}
      <div className={styles.tooltipHint}>Click for details</div>
    </div>
  );

  return (
    <Tooltip content={tooltip} placement="top-start">
      <button
        type="button"
        role="listitem"
        className={cx(styles.row, styles.stepRow, compact && styles.compactRow, problemStyle)}
        onClick={onOpen}
        aria-label={`Step ${step.step} ${step.name}${step.isProblem ? ', problem step' : ''}`}
        data-testid={step.isProblem ? 'problem-step' : 'step'}
      >
        <span className={styles.name}>
          <span className={styles.number}>{step.step}</span>
          <span className={styles.nameText}>{step.name}</span>
          {badges}
        </span>
        {compact ? (
          <span className={styles.compactStats}>
            {formatPercent(step.finishRate)} finish · {formatPercent(step.quitRate)} quit ·{' '}
            {formatMinutes(step.avgMinutes)}
          </span>
        ) : (
          <>
            <Bar value={step.finishRate} max={1} color={green} label={formatPercent(step.finishRate)} />
            <Bar
              value={step.quitRate}
              max={quitMax}
              avg={analysis.avgQuitRate}
              color={red}
              label={formatPercent(step.quitRate)}
              strong={step.quitProblem}
            />
            <Bar
              value={step.avgMinutes ?? 0}
              max={minutesMax}
              avg={analysis.avgMinutes ?? undefined}
              color={blue}
              label={formatMinutes(step.avgMinutes)}
              strong={step.timeProblem}
            />
          </>
        )}
      </button>
    </Tooltip>
  );
}

interface BarProps {
  value: number;
  max: number;
  color: string;
  label: string;
  avg?: number;
  strong?: boolean;
}

function Bar({ value, max, color, label, avg, strong }: BarProps) {
  const styles = useStyles2(getStyles);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <span className={styles.barCell}>
      <span className={styles.track}>
        <span className={styles.fill} style={{ width: pct(value), background: color }} />
        {avg !== undefined && avg > 0 && <span className={styles.avg} style={{ left: pct(avg) }} />}
      </span>
      <span className={cx(styles.barLabel, strong && styles.strong)}>{label}</span>
    </span>
  );
}

/* ---------------------------------------------------------------------------
 * Styles
 * ------------------------------------------------------------------------- */

const getStyles = (theme: GrafanaTheme2) => ({
  wrapper: css`
    font-family: ${theme.typography.fontFamily};
    display: flex;
    flex-direction: column;
    overflow: hidden;
  `,
  // everything but the credit; shrinks (and hides what doesn't fit) so the credit never does
  body: css`
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing(0.75)};
    /* space above the credit; a margin (not padding) so it can be cut off when there is no room */
    & > *:last-child {
      margin-bottom: ${theme.spacing(0.75)};
    }
  `,
  header: css`
    display: flex;
    align-items: center;
    gap: ${theme.spacing(1)};
    min-height: 32px;
    flex-shrink: 0;
  `,
  picker: css`
    min-width: 0;
  `,
  toothName: css`
    font-weight: ${theme.typography.fontWeightMedium};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  `,
  summary: css`
    font-weight: ${theme.typography.fontWeightMedium};
    white-space: nowrap;
  `,
  spacer: css`
    flex: 1;
  `,
  help: css`
    flex-shrink: 0;
    padding: ${theme.spacing(1)};
    border-radius: ${theme.shape.radius.default};
    background: ${theme.colors.background.secondary};
    color: ${theme.colors.text.secondary};
    line-height: 1.4;
    max-height: 40%;
    overflow-y: auto;
  `,
  warning: css`
    flex-shrink: 0;
    color: ${theme.colors.warning.text};
    font-size: ${theme.typography.bodySmall.fontSize};
  `,
  main: css`
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  `,
  mainSide: css`
    flex-direction: row;
    gap: ${theme.spacing(1.5)};
  `,
  listArea: css`
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  `,
  list: css`
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
  `,
  aiSide: css`
    width: 36%;
    max-width: 480px;
    min-width: 280px;
    display: flex;
    flex-direction: column;
    min-height: 0;
  `,
  aiBelow: css`
    flex: 0 1 38%;
    min-height: 120px;
    display: flex;
    flex-direction: column;
  `,
  row: css`
    display: grid;
    grid-template-columns: minmax(180px, 2fr) repeat(3, minmax(64px, 1fr));
    align-items: center;
    gap: ${theme.spacing(1.5)};
    padding: ${theme.spacing(0.25, 1)};
  `,
  columns: css`
    flex-shrink: 0;
    font-size: ${theme.typography.bodySmall.fontSize};
    color: ${theme.colors.text.secondary};
    border-left: 3px solid transparent;
  `,
  stepRow: css`
    flex-shrink: 0;
    width: 100%;
    min-height: 30px;
    border: none;
    border-left: 3px solid transparent;
    border-radius: ${theme.shape.radius.default};
    background: transparent;
    color: ${theme.colors.text.primary};
    text-align: left;
    cursor: pointer;
    font: inherit;
    &:hover {
      background: ${theme.colors.action.hover};
    }
    &:focus-visible {
      outline: 2px solid ${theme.colors.primary.main};
    }
  `,
  compactRow: css`
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    padding: ${theme.spacing(0.5, 1)};
  `,
  name: css`
    display: flex;
    align-items: center;
    gap: ${theme.spacing(0.75)};
    min-width: 0;
  `,
  number: css`
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: ${theme.typography.bodySmall.fontSize};
    background: ${theme.colors.background.secondary};
    border: 1px solid ${theme.colors.border.weak};
  `,
  nameText: css`
    min-width: 3em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,
  badge: css`
    flex-shrink: 0;
    padding: 0 6px;
    border-radius: 8px;
    font-size: 11px;
    line-height: 16px;
    font-weight: ${theme.typography.fontWeightMedium};
    color: ${theme.colors.background.primary};
  `,
  compactStats: css`
    padding-left: 28px;
    font-size: ${theme.typography.bodySmall.fontSize};
    color: ${theme.colors.text.secondary};
  `,
  barCell: css`
    display: flex;
    align-items: center;
    gap: ${theme.spacing(1)};
    min-width: 0;
  `,
  track: css`
    position: relative;
    flex: 1;
    height: 8px;
    border-radius: 4px;
    background: ${theme.colors.background.secondary};
  `,
  fill: css`
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    border-radius: 4px;
  `,
  avg: css`
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 2px;
    margin-left: -1px;
    background: ${theme.colors.text.primary};
    opacity: 0.7;
  `,
  barLabel: css`
    flex-shrink: 0;
    width: 58px;
    white-space: nowrap;
    text-align: right;
    font-size: ${theme.typography.bodySmall.fontSize};
    color: ${theme.colors.text.secondary};
  `,
  strong: css`
    color: ${theme.colors.text.primary};
    font-weight: ${theme.typography.fontWeightBold};
  `,
  legend: css`
    flex-shrink: 0;
    padding-top: ${theme.spacing(0.5)};
    font-size: ${theme.typography.bodySmall.fontSize};
    color: ${theme.colors.text.secondary};
  `,
  legendMark: css`
    display: inline-block;
    width: 2px;
    height: 10px;
    margin: 0 4px 0 8px;
    background: ${theme.colors.text.primary};
    opacity: 0.7;
    vertical-align: middle;
  `,
  tooltip: css`
    max-width: 340px;
    line-height: 1.5;
  `,
  tooltipTitle: css`
    font-weight: ${theme.typography.fontWeightBold};
  `,
  tooltipReason: css`
    margin-top: ${theme.spacing(0.5)};
  `,
  tooltipHint: css`
    margin-top: ${theme.spacing(0.5)};
    opacity: 0.7;
  `,
  empty: css`
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: ${theme.spacing(1)};
    padding: ${theme.spacing(2)};
    text-align: center;
    color: ${theme.colors.text.secondary};
  `,
});
