export class ChatStreamError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ChatStreamError';
    this.status = status;
  }
}

type StreamEvent = {
  text?: unknown;
  error?: { message?: unknown };
  usageWarning?: unknown;
};

type ChatJsonResponse = {
  content?: unknown;
  error?: { message?: unknown };
  usageWarning?: unknown;
};

export interface ChatUsageWarning {
  dailyPercent: 50 | 75 | 90 | null;
  monthlyPercent: 50 | 75 | 90 | null;
}

function parseUsageWarning(value: unknown): ChatUsageWarning | null {
  if (!value || typeof value !== 'object') return null;
  const warning = value as Record<string, unknown>;
  const dailyPercent =
    warning.dailyPercent === 50 || warning.dailyPercent === 75 || warning.dailyPercent === 90
      ? warning.dailyPercent
      : null;
  const monthlyPercent =
    warning.monthlyPercent === 50 || warning.monthlyPercent === 75 || warning.monthlyPercent === 90
      ? warning.monthlyPercent
      : null;
  return dailyPercent || monthlyPercent ? { dailyPercent, monthlyPercent } : null;
}

function notifyUsageWarning(
  value: unknown,
  onUsageWarning?: (warning: ChatUsageWarning) => void
): void {
  const warning = parseUsageWarning(value);
  if (warning) onUsageWarning?.(warning);
}

function parseStreamEvent(
  event: string,
  onText: (text: string) => void,
  onUsageWarning?: (warning: ChatUsageWarning) => void
): void {
  const data = event
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n');
  if (!data) return;

  let payload: StreamEvent;
  try {
    payload = JSON.parse(data) as StreamEvent;
  } catch {
    throw new ChatStreamError('The AI server sent an unreadable streaming response.');
  }

  notifyUsageWarning(payload.usageWarning, onUsageWarning);
  if (typeof payload.error?.message === 'string') {
    throw new ChatStreamError(payload.error.message);
  }
  if (typeof payload.text === 'string') onText(payload.text);
}

export function postChatStream(
  url: string,
  headers: Record<string, string>,
  body: string,
  onText: (text: string) => void,
  signal?: AbortSignal,
  onUsageWarning?: (warning: ChatUsageWarning) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    let settled = false;
    let processedLength = 0;

    const settle = (error?: Error) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', handleSignalAbort);
      if (error) reject(error);
      else resolve();
    };

    const handleSignalAbort = () => request.abort();
    const consumeEvents = (flush = false) => {
      const responseText = request.responseText;
      const eventBoundary = /\r?\n\r?\n/g;
      eventBoundary.lastIndex = processedLength;
      let boundary = eventBoundary.exec(responseText);
      while (boundary) {
        parseStreamEvent(responseText.slice(processedLength, boundary.index), onText, onUsageWarning);
        processedLength = boundary.index + boundary[0].length;
        eventBoundary.lastIndex = processedLength;
        boundary = eventBoundary.exec(responseText);
      }
      if (flush && processedLength < responseText.length) {
        parseStreamEvent(responseText.slice(processedLength), onText, onUsageWarning);
        processedLength = responseText.length;
      }
    };

    request.open('POST', url, true);
    request.setRequestHeader('Accept', 'text/event-stream');
    Object.entries(headers).forEach(([name, value]) => request.setRequestHeader(name, value));

    request.onprogress = () => {
      try {
        consumeEvents();
      } catch (error) {
        settle(error instanceof Error ? error : new Error(String(error)));
        request.abort();
      }
    };

    request.onload = () => {
      try {
        if (request.status < 200 || request.status >= 300) {
          let message = `AI server request failed (HTTP ${request.status}).`;
          try {
            const response = JSON.parse(request.responseText) as ChatJsonResponse;
            notifyUsageWarning(response.usageWarning, onUsageWarning);
            if (typeof response.error?.message === 'string') message = response.error.message;
          } catch {
            // Keep the explicit HTTP status when the server error body is not JSON.
          }
          settle(new ChatStreamError(message, request.status));
          return;
        }
        if (processedLength === 0 && request.responseText.trimStart().startsWith('{')) {
          let response: ChatJsonResponse;
          try {
            response = JSON.parse(request.responseText) as ChatJsonResponse;
          } catch {
            throw new ChatStreamError('The AI server sent an unreadable response.');
          }
          notifyUsageWarning(response.usageWarning, onUsageWarning);
          if (typeof response.error?.message === 'string') {
            throw new ChatStreamError(response.error.message, request.status);
          }
          if (typeof response.content === 'string') onText(response.content);
          settle();
          return;
        }
        consumeEvents(true);
        settle();
      } catch (error) {
        settle(error instanceof Error ? error : new Error(String(error)));
      }
    };

    request.onerror = () => settle(new Error('Network request failed.'));
    request.ontimeout = () => settle(new Error('AI Coach request timed out.'));
    request.onabort = () => {
      settle(new Error(signal?.aborted ? 'AI Coach request was cancelled.' : 'AI Coach request was aborted.'));
    };

    signal?.addEventListener('abort', handleSignalAbort);
    if (signal?.aborted) {
      handleSignalAbort();
      return;
    }
    request.send(body);
  });
}
