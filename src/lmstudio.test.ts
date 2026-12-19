import { AiOfflineError, cleanAiText, getAdvice, normalizeBaseUrl } from './lmstudio';

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response);
}

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('normalizeBaseUrl', () => {
  it('accepts the URL with or without /v1 and slashes', () => {
    expect(normalizeBaseUrl('http://localhost:1234/v1/')).toBe('http://localhost:1234');
    expect(normalizeBaseUrl(' http://localhost:1234 ')).toBe('http://localhost:1234');
    expect(normalizeBaseUrl('')).toBe('http://localhost:1234');
  });
});

describe('cleanAiText', () => {
  it('removes thinking blocks and markdown decoration', () => {
    expect(cleanAiText('<think>hmm</think>\n## Advice\n* **Step 10**: add a video')).toBe(
      'Advice\n- Step 10: add a video'
    );
  });
});

describe('getAdvice', () => {
  it('uses the first chat model and returns the cleaned answer', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ data: [{ id: 'text-embedding-nomic' }, { id: 'google/gemma' }] }))
      .mockReturnValueOnce(jsonResponse({ choices: [{ message: { content: '- **occlusal**: split it in two' } }] }));

    const advice = await getAdvice({ baseUrl: 'http://localhost:1234', summary: 'Tooth: A' });

    expect(advice).toEqual({ text: '- occlusal: split it in two', provider: 'lmstudio', model: 'google/gemma' });
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('http://localhost:1234/v1/chat/completions');
    const sent = JSON.parse(init.body);
    expect(sent.model).toBe('google/gemma');
    expect(sent.messages[1].content).toBe('Tooth: A');
    // No API key is sent.
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('reports "AI offline" when LM Studio is not running', async () => {
    fetchMock.mockReturnValue(Promise.reject(new TypeError('Failed to fetch')));
    await expect(getAdvice({ baseUrl: 'http://localhost:1234', summary: 'x' })).rejects.toBeInstanceOf(AiOfflineError);
  });

  it('explains when no chat model is loaded', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ data: [] }));
    await expect(getAdvice({ baseUrl: 'http://localhost:1234', summary: 'x' })).rejects.toThrow(/no chat model/);
  });
});
