import { BEAT_MAX_AGE_MS, liveState, liveText, readBeat } from './live';

describe('liveState', () => {
  const now = 1_000_000;

  it('is live when the data streams and the bridge reached the database recently', () => {
    expect(liveState({ streaming: true, lastBeat: now - 5000, dbOk: true, now })).toBe('live');
  });

  it('says why it is not live', () => {
    expect(liveState({ streaming: false, lastBeat: now, dbOk: true, now })).toBe('not-live-data');
    expect(liveState({ streaming: true, lastBeat: null, dbOk: true, now })).toBe('no-bridge');
    expect(liveState({ streaming: true, lastBeat: now - BEAT_MAX_AGE_MS - 1, dbOk: true, now })).toBe('no-bridge');
    expect(liveState({ streaming: true, lastBeat: now, dbOk: false, now })).toBe('no-database');
  });

  it('has a short label and a plain explanation for each state', () => {
    expect(liveText('live').label).toBe('Live');
    expect(liveText('no-bridge').help).toMatch(/docker compose up/);
    expect(liveText('no-database').help).toMatch(/DATABASE_URL/);
    expect(liveText('not-live-data').label).toBe('Not live');
  });
});

describe('readBeat', () => {
  // what Grafana Live really sends (copied from a running Grafana 13)
  const schema = {
    schema: {
      name: 'status',
      fields: [{ name: 'labels' }, { name: 'time' }, { name: 'db' }],
    },
    data: { values: [[''], [1797711630214], [1]] },
  };

  it('learns where "db" is from the schema, then reads frames with values only', () => {
    const first = readBeat(schema, null);
    expect(first).toEqual({ dbOk: true, index: 2 });
    expect(readBeat({ data: { values: [[''], [1797711650226], [0]] } }, first.index)).toEqual({
      dbOk: false,
      index: 2,
    });
  });

  it('takes the last column when it has not seen the field names', () => {
    expect(readBeat({ data: { values: [[''], [1797711650226], [0]] } }, null).dbOk).toBe(false);
    expect(readBeat({ data: { values: [[''], [1797711650226], [1]] } }, null).dbOk).toBe(true);
  });

  it('cannot tell from something else', () => {
    expect(readBeat('hello', null).dbOk).toBeNull();
    expect(readBeat({ data: { values: [] } }, null).dbOk).toBeNull();
  });
});
