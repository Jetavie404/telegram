export { TelegramClient } from './client.js';
export { TelegramError, TelegramNetworkError } from './errors.js';

export function makeTelegramBot(token, options = {}) {
  // Imported lazily to keep this factory synchronous and the public API compact.
  return new TelegramClient(token, options);
}

import { TelegramClient } from './client.js';
