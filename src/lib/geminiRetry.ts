const MAX_GEMINI_ATTEMPTS = 3;

function isTransientGeminiError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  const details = error as { status?: unknown; statusCode?: unknown; message?: unknown };
  const status = details.status ?? details.statusCode;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return typeof details.message === 'string' &&
    /\[(429|500|502|503|504)\b/.test(details.message);
}

export function isGeminiUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const details = error as { status?: unknown; statusCode?: unknown; message?: unknown };
  return details.status === 503 ||
    details.statusCode === 503 ||
    (typeof details.message === 'string' && /\[503\b/.test(details.message));
}

export async function sendWithGeminiRetry<T>(
  send: () => Promise<T>,
  wait: (milliseconds: number) => Promise<void> = (milliseconds) =>
    new Promise((resolve) => {
      setTimeout(resolve, milliseconds);
    }),
  onRetry: (attempt: number, delay: number) => void = () => {}
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await send();
    } catch (error) {
      if (!isTransientGeminiError(error) || attempt >= MAX_GEMINI_ATTEMPTS) throw error;
      const delay = 1000 * 2 ** (attempt - 1);
      onRetry(attempt + 1, delay);
      await wait(delay);
    }
  }
}
