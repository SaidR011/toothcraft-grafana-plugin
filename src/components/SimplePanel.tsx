import React from 'react';
import { GrafanaTheme2, PanelProps } from '@grafana/data';
import { SimpleOptions } from 'types';
import { css, cx } from '@emotion/css';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { PanelDataErrorView } from '@grafana/runtime';

interface Props extends PanelProps<SimpleOptions> {}

// Height of the "Developed by" bar at the bottom of the panel.
const CREDIT_HEIGHT = 32;

const getStyles = (theme: GrafanaTheme2) => {
  return {
    wrapper: css`
      font-family: ${theme.typography.fontFamily};
      position: relative;
      display: flex;
      flex-direction: column;
    `,
    content: css`
      position: relative;
      flex: 1;
      min-height: 0;
    `,
    svg: css`
      position: absolute;
      top: 0;
      left: 0;
    `,
    textBox: css`
      position: absolute;
      bottom: 0;
      left: 0;
      padding: 10px;
    `,
    credit: css`
      height: ${CREDIT_HEIGHT}px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border-top: 1px solid ${theme.colors.border.weak};
      color: ${theme.colors.text.primary};
      font-size: ${theme.typography.body.fontSize};
      font-weight: ${theme.typography.fontWeightMedium};
    `,
  };
};

export const SimplePanel: React.FC<Props> = ({ options, data, width, height, fieldConfig, id }) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const contentHeight = Math.max(height - CREDIT_HEIGHT, 0);

  const credit = (
    <div className={styles.credit} data-testid="toothcraft-credit">
      Developed by Said Rustamov
    </div>
  );

  if (data.series.length === 0) {
    return (
      <div
        className={cx(
          styles.wrapper,
          css`
            width: ${width}px;
            height: ${height}px;
          `
        )}
      >
        <div className={styles.content}>
          <PanelDataErrorView fieldConfig={fieldConfig} panelId={id} data={data} needsStringField />
        </div>
        {credit}
      </div>
    );
  }

  return (
    <div
      className={cx(
        styles.wrapper,
        css`
          width: ${width}px;
          height: ${height}px;
        `
      )}
    >
      <div className={styles.content}>
        <svg
          className={styles.svg}
          width={width}
          height={contentHeight}
          xmlns="http://www.w3.org/2000/svg"
          xmlnsXlink="http://www.w3.org/1999/xlink"
          viewBox={`-${width / 2} -${contentHeight / 2} ${width} ${contentHeight}`}
        >
          <g>
            <circle
              data-testid="simple-panel-circle"
              style={{ fill: theme.colors.primary.main }}
              r={Math.max(Math.min(100, contentHeight / 2 - 10, width / 2 - 10), 0)}
            />
          </g>
        </svg>

        <div className={styles.textBox}>
          {options.showSeriesCount && (
            <div data-testid="simple-panel-series-counter">Number of series: {data.series.length}</div>
          )}
          <div>Text option value: {options.text}</div>
        </div>
      </div>
      {credit}
    </div>
  );
};
