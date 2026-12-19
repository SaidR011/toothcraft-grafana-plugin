import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { Alert, Button, Modal, useStyles2 } from '@grafana/ui';
import { formatMinutes, formatPercent, formatRatio, ToothAnalysis } from '../analysis';

interface Props {
  analysis: ToothAnalysis;
  index: number;
  onChange: (index: number) => void;
  onClose: () => void;
}

/** The detail view that opens when a step is clicked. */
export function StepDetails({ analysis, index, onChange, onClose }: Props) {
  const styles = useStyles2(getStyles);
  const step = analysis.steps[index];
  if (!step) {
    return null;
  }

  const stats: Array<[string, string]> = [
    ['Students started', String(step.started)],
    ['Finished', `${step.finished} (${formatPercent(step.finishRate)})`],
    ['Quit', `${step.quit} (${formatPercent(step.quitRate)})`],
    ['Left', String(step.left)],
    ['Average time', formatMinutes(step.avgMinutes)],
  ];

  const compare: Array<[string, string, string, number | null]> = [
    ['Quit rate', formatPercent(step.quitRate), formatPercent(analysis.avgQuitRate), step.quitRatio],
    ['Time', formatMinutes(step.avgMinutes), formatMinutes(analysis.avgMinutes), step.timeRatio],
  ];

  return (
    <Modal
      isOpen
      title={`Step ${step.step}: ${step.name}`}
      onDismiss={onClose}
      className={styles.modal}
    >
      <div className={styles.tooth}>{analysis.tooth}</div>

      {step.isProblem ? (
        <Alert severity="warning" title="Problem step" className={styles.alert}>
          <ul className={styles.reasons}>
            {step.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Alert>
      ) : (
        <Alert severity="success" title="Not a problem step" className={styles.alert}>
          Its quit rate and time are below {formatRatio(analysis.threshold)} the tooth&apos;s average.
        </Alert>
      )}

      <div className={styles.grid}>
        {stats.map(([label, value]) => (
          <div key={label} className={styles.stat}>
            <div className={styles.label}>{label}</div>
            <div className={styles.value}>{value}</div>
          </div>
        ))}
      </div>

      <table className={styles.table}>
        <thead>
          <tr>
            <th />
            <th>This step</th>
            <th>Tooth average</th>
            <th>Compared</th>
          </tr>
        </thead>
        <tbody>
          {compare.map(([label, mine, avg, ratio]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{mine}</td>
              <td>{avg}</td>
              <td className={ratio !== null && ratio >= analysis.threshold ? styles.high : undefined}>
                {ratio === null ? '–' : formatRatio(ratio)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <Modal.ButtonRow>
        <Button variant="secondary" icon="angle-left" disabled={index === 0} onClick={() => onChange(index - 1)}>
          Previous step
        </Button>
        <Button
          variant="secondary"
          icon="angle-right"
          disabled={index === analysis.steps.length - 1}
          onClick={() => onChange(index + 1)}
        >
          Next step
        </Button>
        <Button onClick={onClose}>Close</Button>
      </Modal.ButtonRow>
    </Modal>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  modal: css`
    width: min(560px, 95vw);
  `,
  tooth: css`
    color: ${theme.colors.text.secondary};
    margin-bottom: ${theme.spacing(1.5)};
  `,
  alert: css`
    margin-bottom: ${theme.spacing(2)};
  `,
  reasons: css`
    margin: 0;
    padding-left: ${theme.spacing(2)};
  `,
  grid: css`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: ${theme.spacing(1)};
    margin-bottom: ${theme.spacing(2)};
  `,
  stat: css`
    padding: ${theme.spacing(1)};
    border: 1px solid ${theme.colors.border.weak};
    border-radius: ${theme.shape.radius.default};
  `,
  label: css`
    font-size: ${theme.typography.bodySmall.fontSize};
    color: ${theme.colors.text.secondary};
  `,
  value: css`
    font-size: ${theme.typography.h4.fontSize};
  `,
  table: css`
    width: 100%;
    border-collapse: collapse;
    th,
    td {
      padding: ${theme.spacing(0.5, 1)};
      text-align: left;
      border-bottom: 1px solid ${theme.colors.border.weak};
    }
    thead th {
      color: ${theme.colors.text.secondary};
      font-weight: ${theme.typography.fontWeightMedium};
    }
  `,
  high: css`
    color: ${theme.colors.warning.text};
    font-weight: ${theme.typography.fontWeightBold};
  `,
});
