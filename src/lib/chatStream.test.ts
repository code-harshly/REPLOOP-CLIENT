import { postChatStream } from './chatStream';

class MockXMLHttpRequest {
  status = 200;
  responseText = '';
  onprogress: (() => void) | null = null;
  onload: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor(
    private readonly responseStatus: number,
    private readonly responseBody: string
  ) {}

  open(): void {}

  setRequestHeader(): void {}

  send(): void {
    this.status = this.responseStatus;
    this.responseText = this.responseBody;
    this.onprogress?.();
    this.onload?.();
  }

  abort(): void {
    this.onabort?.();
  }
}

describe('postChatStream usage warnings', () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'XMLHttpRequest');

  afterEach(() => {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, 'XMLHttpRequest', originalDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'XMLHttpRequest');
    }
  });

  function installResponse(status: number, body: string): void {
    Object.defineProperty(globalThis, 'XMLHttpRequest', {
      configurable: true,
      value: class extends MockXMLHttpRequest {
        constructor() {
          super(status, body);
        }
      },
    });
  }

  it('notifies for daily and monthly thresholds in a stream event', async () => {
    installResponse(
      200,
      'data: {"usageWarning":{"dailyPercent":50,"monthlyPercent":75}}\n\n' +
        'data: {"text":"Reply"}\n\n'
    );
    const warnings: unknown[] = [];
    const replies: string[] = [];

    await postChatStream('/chat', {}, '{}', (text) => replies.push(text), undefined, (warning) => {
      warnings.push(warning);
    });

    expect(warnings).toEqual([{ dailyPercent: 50, monthlyPercent: 75 }]);
    expect(replies).toEqual(['Reply']);
  });

  it('notifies before rejecting a quota response returned as JSON', async () => {
    installResponse(
      429,
      JSON.stringify({
        usageWarning: { dailyPercent: 90, monthlyPercent: null },
        error: { message: 'Daily allowance reached.' },
      })
    );
    const warnings: unknown[] = [];

    await expect(
      postChatStream('/chat', {}, '{}', () => {}, undefined, (warning) => warnings.push(warning))
    ).rejects.toMatchObject({
      message: 'Daily allowance reached.',
      status: 429,
    });

    expect(warnings).toEqual([{ dailyPercent: 90, monthlyPercent: null }]);
  });
});
