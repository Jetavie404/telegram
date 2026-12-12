import { TelegramClient } from './client.js';

export { TelegramClient } from './client.js';
export { TelegramError, TelegramNetworkError } from './errors.js';
export { InputFile } from './input-file.js';
export { createWebhookHandler } from './webhook.js';
export { createContext, composeMiddleware, createModerationMiddleware } from './middleware.js';

export function makeTelegramBot(token, options = {}) {
  return new TelegramClient(token, options);
}
