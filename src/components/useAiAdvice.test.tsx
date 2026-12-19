import { act, renderHook } from '@testing-library/react';
import { AiRequest, useAiAdvice } from './useAiAdvice';

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockImplementation(() =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ advice: '- Show step 5 slower', model: 'claude-haiku-5-5', cached: false }),
    } as Response)
  );
});

function request(summary: string, tooth = 'incisor'): AiRequest {
  return {
    provider: 'claude',
    tooth,
    summary,
    steps: [],
    adviceUrl: 'https://example.test/api/advice',
    lmStudioUrl: '',
    lmStudioModel: '',
  };
}

// the hook waits 800 ms before asking
const wait = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 900)));

it('keeps the answer when the numbers change (live updates) and asks again only on request', async () => {
  const { result, rerender, unmount } = renderHook(({ r }) => useAiAdvice(true, r), {
    initialProps: { r: request('numbers 1') },
  });
  await wait();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(result.current.status).toBe('ready');
  expect(result.current.outdated).toBe(false);

  // a live update brings new numbers: no new question, the old answer is marked
  rerender({ r: request('numbers 2') });
  await wait();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(result.current.status).toBe('ready');
  expect(result.current.outdated).toBe(true);

  // "Update advice"
  act(() => result.current.retry());
  await wait();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(result.current.outdated).toBe(false);
  unmount();
});

it('asks by itself for another tooth', async () => {
  const { rerender, unmount } = renderHook(({ r }) => useAiAdvice(true, r), {
    initialProps: { r: request('a', 'premolar') },
  });
  await wait();
  rerender({ r: request('a', 'other-premolar') });
  await wait();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  unmount();
});
