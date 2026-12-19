import React, { useMemo } from 'react';
import { css, cx } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { canvasMeasure, CREDIT_LINES, fitCredit } from '../credit';

interface Props {
  /** The panel's width and height (px): the credit sizes itself to always fit. */
  width: number;
  height: number;
}

/** "Developed by Said Rustamov", always fully visible at the bottom of the panel. */
export function Credit({ width, height }: Props) {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const fontWeight = theme.typography.fontWeightMedium;
  const measure = useMemo(() => canvasMeasure(theme.typography.fontFamily, fontWeight), [theme, fontWeight]);
  const fit = useMemo(() => fitCredit(width, height, measure), [width, height, measure]);

  return (
    <div
      className={styles.credit}
      style={{ height: fit.height, fontSize: fit.fontSize }}
      data-testid="toothcraft-credit"
      data-lines={fit.lines}
    >
      <span className={styles.text}>
        {/* the space stays in the text (it reads "Developed by Said Rustamov"); on two lines it is not shown */}
        <span className={cx(styles.piece, fit.lines === 2 && styles.ownLine)}>{CREDIT_LINES[0]}</span>{' '}
        <span className={cx(styles.piece, fit.lines === 2 && styles.ownLine)}>{CREDIT_LINES[1]}</span>
      </span>
    </div>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  credit: css`
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 4px;
    border-top: 1px solid ${theme.colors.border.weak};
    color: ${theme.colors.text.primary};
    font-weight: ${theme.typography.fontWeightMedium};
    line-height: 1.25;
    text-align: center;
    overflow: visible;
  `,
  text: css`
    display: block;
  `,
  piece: css`
    white-space: nowrap;
  `,
  ownLine: css`
    display: block;
  `,
});
