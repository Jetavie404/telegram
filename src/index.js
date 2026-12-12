import { TelegramClient } from './client.js';

export { TelegramClient } from './client.js';
export { TelegramError, TelegramNetworkError } from './errors.js';

export function makeTelegramBot(token, options = {}) {
  return new TelegramClient(token, options);
}
