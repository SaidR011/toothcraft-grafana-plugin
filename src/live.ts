/**
 * The "Live" indicator. Live updates come from the Toothcraft data source (it re-reads the numbers
 * when Grafana Live reports new events). The live bridge (in the data source's repo) also sends a
 * heartbeat every 10 seconds on stream/toothcraft/status saying whether it reaches the database.
 */
import { LiveChannelAddress, LiveChannelScope } from '@grafana/data';

export const LIVE_STATUS: LiveChannelAddress = { scope: LiveChannelScope.Stream, stream: 'toothcraft', path: 'status' };

/** A heartbeat older than this means the bridge has stopped. */
export const BEAT_MAX_AGE_MS = 25_000;

export type LiveState = 'live' | 'no-database' | 'no-bridge' | 'not-live-data';

export interface LiveInput {
  /** The panel's data comes from a query that keeps listening (LoadingState.Streaming). */
  streaming: boolean;
  /** When the last heartbeat arrived (ms), or null. */
  lastBeat: number | null;
  /** What the last heartbeat said about the database. */
  dbOk: boolean;
  now: number;
}

export function liveState({ streaming, lastBeat, dbOk, now }: LiveInput): LiveState {
  if (!streaming) {
    return 'not-live-data';
  }
  if (lastBeat === null || now - lastBeat > BEAT_MAX_AGE_MS) {
    return 'no-bridge';
  }
  return dbOk ? 'live' : 'no-database';
}

export function liveText(state: LiveState): { label: string; help: string } {
  switch (state) {
    case 'live':
      return {
        label: 'Live',
        help: 'Live: this panel updates by itself a few seconds after a student opens or finishes a step.',
      };
    case 'no-database':
      return {
        label: 'Not live',
        help: 'Not live: the live bridge is running but has no database address. Put DATABASE_URL in the .env file next to docker-compose.yaml and restart it.',
      };
    case 'no-bridge':
      return {
        label: 'Not live',
        help: 'Not live: the live bridge is not running. Start it with "docker compose up" in the data source folder.',
      };
    default:
      return {
        label: 'Not live',
        help: 'Not live: this data does not update by itself. Live updates need the Toothcraft data source with live updates on, and a time range that ends at "now".',
      };
  }
}

/**
 * Reads the "db" value from a heartbeat. Grafana Live sends data frames as JSON: the field names
 * (schema) come once, in the first status event; later messages carry only the values.
 * Without field names, "db" is taken to be the last column (the bridge sends only that value).
 * Returns the db value (null if it can't tell) and the field index to remember.
 */
export function readBeat(message: unknown, knownIndex: number | null): { dbOk: boolean | null; index: number | null } {
  const m = message as { schema?: { fields?: Array<{ name?: string }> }; data?: { values?: unknown[][] } } | null;
  let index = knownIndex;
  const fields = m?.schema?.fields;
  if (Array.isArray(fields)) {
    const i = fields.findIndex((f) => f?.name === 'db');
    index = i >= 0 ? i : null;
  }
  const values = m?.data?.values;
  if (!Array.isArray(values) || !values.length) {
    return { dbOk: null, index };
  }
  const column = values[index ?? values.length - 1];
  if (!Array.isArray(column) || !column.length) {
    return { dbOk: null, index };
  }
  const last = column[column.length - 1];
  return { dbOk: Number(last) === 1, index };
}
