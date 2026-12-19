import React, { useEffect, useRef, useState } from 'react';
import { css, cx, keyframes } from '@emotion/css';
import { GrafanaTheme2, isLiveChannelMessageEvent, isLiveChannelStatusEvent } from '@grafana/data';
import { getGrafanaLiveSrv } from '@grafana/runtime';
import { Tooltip, useStyles2 } from '@grafana/ui';
import { LIVE_STATUS, liveState, liveText, readBeat } from '../live';

interface Props {
  /** The panel's data is from a query that keeps listening for new events. */
  streaming: boolean;
  /** Changes whenever new data arrives (to flash the badge and count updates). */
  dataVersion: unknown;
  compact?: boolean;
}

/** Listens to the live bridge's heartbeat on Grafana Live. */
function useHeartbeat() {
  const [beat, setBeat] = useState<{ at: number; dbOk: boolean } | null>(null);
  const index = useRef<number | null>(null);
  useEffect(() => {
    let sub: { unsubscribe(): void } | undefined;
    try {
      sub = getGrafanaLiveSrv()
        .getStream(LIVE_STATUS)
        .subscribe((event) => {
          // The first status event carries the field names (and an old value): learn where "db" is.
          if (isLiveChannelStatusEvent(event) && event.message) {
            index.current = readBeat(event.message, index.current).index;
            return;
          }
          if (!isLiveChannelMessageEvent(event)) {
            return;
          }
          const read = readBeat(event.message, index.current);
          index.current = read.index;
          setBeat({ at: Date.now(), dbOk: read.dbOk === true });
        });
    } catch {
      // Grafana Live is not available: the badge says "Not live".
    }
    return () => sub?.unsubscribe();
  }, []);
  return beat;
}

export function LiveBadge({ streaming, dataVersion, compact }: Props) {
  const styles = useStyles2(getStyles);
  const beat = useHeartbeat();
  const [now, setNow] = useState(() => Date.now());
  // How often new data arrived since the panel opened (the first data is not an "update").
  const [seen, setSeen] = useState({ version: dataVersion, updates: 0 });

  // Re-check every 5 s, so a stopped bridge shows up as "Not live".
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  if (seen.version !== dataVersion) {
    setSeen({ version: dataVersion, updates: seen.updates + 1 });
  }

  const state = liveState({ streaming, lastBeat: beat?.at ?? null, dbOk: beat?.dbOk ?? false, now });
  const { label, help } = liveText(state);
  const live = state === 'live';
  const updates =
    seen.updates === 0
      ? ''
      : ` New data arrived ${seen.updates === 1 ? 'once' : `${seen.updates} times`} since the panel opened.`;

  return (
    <Tooltip content={help + updates}>
      <span
        className={cx(styles.badge, live ? styles.on : styles.off)}
        data-testid="live-badge"
        data-state={state}
        data-updates={seen.updates}
        aria-label={live ? 'Live' : 'Not live'}
        tabIndex={0}
      >
        {/* a new key restarts the pulse each time new data arrives */}
        <span
          key={seen.updates}
          className={cx(styles.dot, live && styles.dotOn, live && seen.updates > 0 && styles.flash)}
        />
        {!compact && label}
      </span>
    </Tooltip>
  );
}

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(115, 191, 105, 0.7); }
  70% { box-shadow: 0 0 0 6px rgba(115, 191, 105, 0); }
  100% { box-shadow: 0 0 0 0 rgba(115, 191, 105, 0); }
`;

const getStyles = (theme: GrafanaTheme2) => ({
  badge: css`
    display: inline-flex;
    align-items: center;
    gap: ${theme.spacing(0.5)};
    padding: ${theme.spacing(0, 0.75)};
    height: 22px;
    border-radius: 11px;
    font-size: ${theme.typography.bodySmall.fontSize};
    font-weight: ${theme.typography.fontWeightMedium};
    white-space: nowrap;
    cursor: default;
  `,
  on: css`
    color: ${theme.colors.success.text};
    background: ${theme.colors.success.transparent};
  `,
  off: css`
    color: ${theme.colors.text.secondary};
    background: ${theme.colors.background.secondary};
  `,
  dot: css`
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${theme.colors.text.disabled};
  `,
  dotOn: css`
    background: ${theme.colors.success.main};
  `,
  flash: css`
    animation: ${pulse} 1s ease-out 3;
  `,
});
