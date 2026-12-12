import { EventEmitter } from 'node:events';

export interface TelegramClientOptions {
  apiRoot?: string;
  timeout?: number;
  polling?: {
    timeout?: number;
    retryDelay?: number;
    allowedUpdates?: string[];
  };
}

export interface TelegramApiErrorParameters {
  retry_after?: number;
  migrate_to_chat_id?: number;
}

export class TelegramError extends Error {
  code: number | null;
  description: string;
  parameters: TelegramApiErrorParameters | null;
  method: string | null;
}

export class TelegramNetworkError extends Error {}

export class TelegramClient extends EventEmitter {
  constructor(token: string, options?: TelegramClientOptions);
  readonly token: string;
  readonly offset: number;
  readonly polling: boolean;
  call<T = unknown>(method: string, payload?: Record<string, unknown>, options?: { timeout?: number; signal?: AbortSignal }): Promise<T>;
  getMe(): Promise<Record<string, unknown>>;
  getUpdates(payload?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  sendMessage(chatId: number | string, text: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendPhoto(chatId: number | string, photo: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendDocument(chatId: number | string, document: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendVideo(chatId: number | string, video: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendAudio(chatId: number | string, audio: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendAnimation(chatId: number | string, animation: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendVoice(chatId: number | string, voice: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendLocation(chatId: number | string, latitude: number, longitude: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendContact(chatId: number | string, phoneNumber: string, firstName: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendVenue(chatId: number | string, latitude: number, longitude: number, title: string, address: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendPoll(chatId: number | string, question: string, options: string[], extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendChatAction(chatId: number | string, action: string, extra?: Record<string, unknown>): Promise<boolean>;
  forwardMessage(chatId: number | string, fromChatId: number | string, messageId: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  copyMessage(chatId: number | string, fromChatId: number | string, messageId: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  editMessageText(text: string, extra?: Record<string, unknown>): Promise<Record<string, unknown> | boolean>;
  deleteMessage(chatId: number | string, messageId: number): Promise<boolean>;
  answerCallbackQuery(callbackQueryId: string, extra?: Record<string, unknown>): Promise<boolean>;
  getFile(fileId: string): Promise<Record<string, unknown>>;
  getChat(chatId: number | string): Promise<Record<string, unknown>>;
  getChatMember(chatId: number | string, userId: number): Promise<Record<string, unknown>>;
  getChatAdministrators(chatId: number | string): Promise<Record<string, unknown>[]>;
  pinChatMessage(chatId: number | string, messageId: number, extra?: Record<string, unknown>): Promise<boolean>;
  unpinChatMessage(chatId: number | string, messageId: number, extra?: Record<string, unknown>): Promise<boolean>;
  setWebhook(url: string, extra?: Record<string, unknown>): Promise<boolean>;
  deleteWebhook(extra?: Record<string, unknown>): Promise<boolean>;
  getWebhookInfo(): Promise<Record<string, unknown>>;
  startPolling(options?: TelegramClientOptions['polling']): Promise<void>;
  stopPolling(): Promise<void>;
}

export function makeTelegramBot(token: string, options?: TelegramClientOptions): TelegramClient;
