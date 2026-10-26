export const MAX_CHAT_MESSAGES_PER_REQUEST = 40;

export function getRecentChatMessages<T>(messages: readonly T[]): T[] {
  return messages.slice(-MAX_CHAT_MESSAGES_PER_REQUEST);
}
