import { StepStat } from './analysis';
import { AiOfflineError, DEFAULT_ADVICE_URL } from './ai';
import { getClaudeAdvice, toAdviceSteps, toId } from './claudeAdvice';

function reply(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => (body === undefined ? Promise.reject(new Error('not JSON')) : Promise.resolve(body)),
  } as Response);
}

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

const STEP: StepStat = {
  tooth: 'Maxillary central incisor',
  step: 5,
  name: 'narrow-palatal',
  started: 34,
  finished: 26,
  quit: 8,
  left: 8,
  finishRate: 26 / 34,
  quitRate: 8 / 34,
  avgMinutes: 17,
};

describe('toId', () => {
  it('turns names into the ids the website accepts', () => {
    expect(toId('Maxillary central incisor')).toBe('maxillary-central-incisor');
    expect(toId('  Narrow  Palatal! ')).toBe('narrow-palatal');
    expect(toId('***')).toBe('unknown');
    expect(toId('x'.repeat(60))).toHaveLength(48);
  });
});

describe('toAdviceSteps', () => {
  it('sends the numbers in the /api/stats shape', () => {
    expect(toAdviceSteps([STEP])).toEqual([
      {
        tooth: 'maxillary-central-incisor',
        step: 5,
        step_id: 'narrow-palatal',
        started: 34,
        finished: 26,
        quit: 8,
        left: 8,
        finish_rate: 26 / 34,
        quit_rate: 8 / 34,
        avg_minutes: 17,
      },
    ]);
  });

  it('keeps numbers in range', () => {
    const [s] = toAdviceSteps([{ ...STEP, started: 3.6, quit: -2, quitRate: NaN, finishRate: 1.2, avgMinutes: null }]);
    expect(s).toMatchObject({ started: 4, quit: 0, quit_rate: null, finish_rate: 1, avg_minutes: null });
  });
});

describe('getClaudeAdvice', () => {
  it('posts the steps to the website and says which model answered', async () => {
    fetchMock.mockReturnValueOnce(reply({ advice: '- Split step 5', model: 'claude-haiku-5-5', cached: true }));

    const advice = await getClaudeAdvice({ steps: [STEP] });

    expect(advice).toEqual({ text: '- Split step 5', provider: 'claude', model: 'claude-haiku-5-5', cached: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(DEFAULT_ADVICE_URL);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ steps: toAdviceSteps([STEP]), lang: 'en' });
  });

  it('removes markdown stars from the answer', async () => {
    fetchMock.mockReturnValueOnce(reply({ advice: '- **Step 5** is the top priority.', model: 'm' }));
    expect((await getClaudeAdvice({ steps: [STEP] })).text).toBe('- Step 5 is the top priority.');
  });

  it('uses the Advice URL option when it is set', async () => {
    fetchMock.mockReturnValueOnce(reply({ advice: '- ok', model: 'm' }));
    await getClaudeAdvice({ url: ' http://localhost:4180/api/advice ', steps: [STEP] });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:4180/api/advice');
  });

  it('says plainly when the hourly limit is reached', async () => {
    fetchMock.mockReturnValueOnce(
      reply({ error: 'limit reached: 10 AI answers per hour from one address. Try again later.' }, 429)
    );
    await expect(getClaudeAdvice({ steps: [STEP] })).rejects.toThrow(
      'limit reached: 10 AI answers per hour from one address. Try again later.'
    );
  });

  it("passes on the server's reason when advice is switched off", async () => {
    fetchMock.mockReturnValueOnce(reply({ error: 'AI advice is not available right now' }, 503));
    await expect(getClaudeAdvice({ steps: [STEP] })).rejects.toThrow(
      'Claude advice failed: AI advice is not available right now. Try again in a minute.'
    );
  });

  it('points at the Advice URL option on a 404', async () => {
    fetchMock.mockReturnValueOnce(reply(undefined, 404));
    await expect(getClaudeAdvice({ url: 'https://example.com/nope', steps: [STEP] })).rejects.toThrow(
      'No advice service at example.com (404). Check the "Advice URL" option.'
    );
  });

  it('is "offline" when the website cannot be reached', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const err = await getClaudeAdvice({ steps: [STEP] }).catch((e) => e);
    expect(err).toBeInstanceOf(AiOfflineError);
    expect(err.message).toContain('Could not reach the Claude advice service at toothcraftx.vercel.app');
  });

  it('refuses an answer without advice', async () => {
    fetchMock.mockReturnValueOnce(reply({ model: 'm' }));
    await expect(getClaudeAdvice({ steps: [STEP] })).rejects.toThrow('sent an answer without advice');
  });
});
