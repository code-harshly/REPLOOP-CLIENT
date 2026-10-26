import { isGeminiUnavailableError, sendWithGeminiRetry } from './geminiRetry';

describe('sendWithGeminiRetry', () => {
  it('retries temporary Gemini overload errors with exponential backoff', async () => {
    const send = jest.fn()
      .mockRejectedValueOnce(new Error('[503 Service Unavailable] high demand'))
      .mockRejectedValueOnce({ status: 429, message: 'rate limited' })
      .mockResolvedValue('answer');
    const wait = jest.fn(() => Promise.resolve());
    const onRetry = jest.fn();

    await expect(sendWithGeminiRetry(send, wait, onRetry)).resolves.toBe('answer');

    expect(send).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls).toEqual([[1000], [2000]]);
    expect(onRetry.mock.calls).toEqual([[2, 1000], [3, 2000]]);
  });

  it('does not retry non-transient errors', async () => {
    const error = new Error('invalid API key');
    const send = jest.fn().mockRejectedValue(error);
    const wait = jest.fn(() => Promise.resolve());

    await expect(sendWithGeminiRetry(send, wait)).rejects.toBe(error);
    expect(send).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it('stops after three attempts and identifies a final 503', async () => {
    const error = new Error('[503 Service Unavailable] high demand');
    const send = jest.fn().mockRejectedValue(error);
    const wait = jest.fn(() => Promise.resolve());

    await expect(sendWithGeminiRetry(send, wait)).rejects.toBe(error);
    expect(send).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
    expect(isGeminiUnavailableError(error)).toBe(true);
    expect(isGeminiUnavailableError(new Error('invalid API key'))).toBe(false);
  });
});
