import { getRecentChatMessages, MAX_CHAT_MESSAGES_PER_REQUEST } from './chatHistory';

describe('getRecentChatMessages', () => {
  it('keeps only the newest messages when a conversation exceeds the request window', () => {
    const messages = Array.from({ length: MAX_CHAT_MESSAGES_PER_REQUEST + 5 }, (_, index) => index);

    expect(getRecentChatMessages(messages)).toEqual(
      messages.slice(-MAX_CHAT_MESSAGES_PER_REQUEST)
    );
    expect(messages).toHaveLength(MAX_CHAT_MESSAGES_PER_REQUEST + 5);
  });

  it('preserves all messages when the conversation fits the request window', () => {
    const messages = ['hello', 'hi'];

    expect(getRecentChatMessages(messages)).toEqual(messages);
  });
});
