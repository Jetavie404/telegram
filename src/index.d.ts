import { EventEmitter } from 'node:events';

export interface TelegramClientOptions {
  apiRoot?: string;
  timeout?: number;
  fetch?: typeof fetch;
  polling?: {
    timeout?: number;
    retryDelay?: number;
    allowedUpdates?: string[];
    limit?: number;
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

export class InputFile {
  constructor(data: Blob | Buffer | Uint8Array, options?: { filename?: string; contentType?: string });
  readonly data: Blob | Buffer | Uint8Array;
  readonly filename: string;
  readonly contentType: string;
  static fromBuffer(buffer: Buffer | Uint8Array, filename?: string, contentType?: string): InputFile;
  static fromPath(path: string, options?: { filename?: string; contentType?: string }): Promise<InputFile>;
  static fromBlob(blob: Blob, filename?: string): InputFile;
}

export interface WebhookHandlerOptions {
  path?: string;
  secretToken?: string;
  maxBodyBytes?: number;
}

export function createWebhookHandler(
  client: TelegramClient,
  options?: WebhookHandlerOptions
): (request: import('node:http').IncomingMessage, response: import('node:http').ServerResponse) => Promise<void>;

export interface TelegramContext {
  bot: TelegramClient; update: Record<string, unknown> & { update_id: number };
  updateType?: string; payload?: any; message?: any; callbackQuery?: any; chat?: any; from?: any;
  text: string; match: any;
  reply(text: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  replyWithHTML(text: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  deleteMessage(): Promise<boolean>; answerCallbackQuery(extra?: Record<string, unknown>): Promise<boolean>;
  ban(userId: number, extra?: Record<string, unknown>): Promise<boolean>;
  restrict(userId: number, permissions: Record<string, unknown>, extra?: Record<string, unknown>): Promise<boolean>;
  getChatMember(userId: number): Promise<Record<string, unknown>>;
}
export type TelegramMiddleware = (ctx: TelegramContext, next: () => Promise<unknown>) => unknown | Promise<unknown>;
export interface ModerationRuleOptions {
  skipAdmins?: boolean;
  deleteMessage?: boolean;
  stop?: boolean;
  warn?: boolean;
  warningLimit?: number;
  warningMessage?: string;
  muteDuration?: number;
  muteMessage?: string | false;
}
export interface AntiLinkOptions extends ModerationRuleOptions {
  allowlist?: string[];
}
export interface AntiFloodOptions extends ModerationRuleOptions {
  windowMs?: number;
  limit?: number;
}
export interface ModerationOptions {
  welcome?: boolean | string | ((user: any, chat: any) => string);
  welcomeMessage?: string | ((user: any, chat: any) => string); welcomeBots?: boolean;
  left?: boolean | string | ((user: any, chat: any) => string);
  leftMessage?: string | ((user: any, chat: any) => string);
  afk?: boolean | { command?: string };
  antiLink?: boolean | AntiLinkOptions;
  antiFlood?: boolean | AntiFloodOptions;
  ignoreUsers?: Array<number | string>;
}
export interface ModerationMiddleware extends TelegramMiddleware {
  getWarnings(chatId: number | string, userId: number | string): number;
  resetWarnings(chatId: number | string, userId: number | string): boolean;
}
export function createContext(bot: TelegramClient, update: Record<string, unknown> & { update_id: number }): TelegramContext;
export function composeMiddleware(middleware: TelegramMiddleware[]): (ctx: TelegramContext) => Promise<unknown>;
export function createModerationMiddleware(options?: ModerationOptions): ModerationMiddleware;

export class TelegramClient extends EventEmitter {
  constructor(token: string, options?: TelegramClientOptions);
  use(middleware: TelegramMiddleware): this;
  command(name: string, handler: TelegramMiddleware): this;
  onText(pattern: RegExp, handler: TelegramMiddleware): this;
  readonly token: string;
  readonly offset: number;
  readonly polling: boolean;
  call<T = unknown>(method: string, payload?: Record<string, unknown>, options?: { timeout?: number; signal?: AbortSignal }): Promise<T>;
  logOut(): Promise<boolean>;
  close(): Promise<boolean>;
  setMyCommands(commands: Record<string, unknown>[], extra?: Record<string, unknown>): Promise<boolean>;
  getMyCommands(extra?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  deleteMyCommands(extra?: Record<string, unknown>): Promise<boolean>;
  setMyName(name: string, extra?: Record<string, unknown>): Promise<boolean>;
  getMyName(extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  setMyDescription(description: string, extra?: Record<string, unknown>): Promise<boolean>;
  getMyDescription(extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  setMyShortDescription(description: string, extra?: Record<string, unknown>): Promise<boolean>;
  getMyShortDescription(extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  setChatMenuButton(extra?: Record<string, unknown>): Promise<boolean>;
  getChatMenuButton(extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  setMyDefaultAdministratorRights(extra?: Record<string, unknown>): Promise<boolean>;
  getMyDefaultAdministratorRights(extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  answerInlineQuery(queryId: string, results: Record<string, unknown>[], extra?: Record<string, unknown>): Promise<boolean>;
  answerWebAppQuery(queryId: string, result: Record<string, unknown>): Promise<Record<string, unknown>>;
  setMySettings(settings?: Record<string, unknown>): Promise<boolean>;
  getMe(): Promise<Record<string, unknown>>;
  getUpdates(payload?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  sendMessage(chatId: number | string, text: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendDice(chatId: number | string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendPhoto(chatId: number | string, photo: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendDocument(chatId: number | string, document: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendVideo(chatId: number | string, video: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendAudio(chatId: number | string, audio: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendAnimation(chatId: number | string, animation: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendVoice(chatId: number | string, voice: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendVideoNote(chatId: number | string, videoNote: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendSticker(chatId: number | string, sticker: string | InputFile | Blob | Buffer | Uint8Array, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  stopPoll(chatId: number | string, messageId: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  editMessageMedia(media: Record<string, unknown>, extra?: Record<string, unknown>): Promise<Record<string, unknown> | boolean>;
  setMessageReaction(chatId: number | string, messageId: number, reaction: Record<string, unknown>[], extra?: Record<string, unknown>): Promise<boolean>;
  sendMediaGroup(chatId: number | string, media: Record<string, unknown>[], extra?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  sendLocation(chatId: number | string, latitude: number, longitude: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendContact(chatId: number | string, phoneNumber: string, firstName: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendVenue(chatId: number | string, latitude: number, longitude: number, title: string, address: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendPoll(chatId: number | string, question: string, options: string[], extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendChatAction(chatId: number | string, action: string, extra?: Record<string, unknown>): Promise<boolean>;
  forwardMessage(chatId: number | string, fromChatId: number | string, messageId: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  copyMessage(chatId: number | string, fromChatId: number | string, messageId: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  editMessageText(text: string, extra?: Record<string, unknown>): Promise<Record<string, unknown> | boolean>;
  editMessageCaption(extra?: Record<string, unknown>): Promise<Record<string, unknown> | boolean>;
  editMessageReplyMarkup(extra?: Record<string, unknown>): Promise<Record<string, unknown> | boolean>;
  getChatMemberCount(chatId: number | string): Promise<number>;
  getUserProfilePhotos(userId: number, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  leaveChat(chatId: number | string): Promise<boolean>;
  deleteMessage(chatId: number | string, messageId: number): Promise<boolean>;
  answerCallbackQuery(callbackQueryId: string, extra?: Record<string, unknown>): Promise<boolean>;
  getFile(fileId: string): Promise<Record<string, unknown>>;
  getFileLink(fileId: string): Promise<string>;
  downloadFile(fileId: string, options?: { signal?: AbortSignal; headers?: Record<string, string>; timeout?: number }): Promise<Buffer>;
  processUpdate(update: Record<string, unknown> & { update_id: number }): boolean;
  editMessageLiveLocation(latitude: number, longitude: number, extra?: Record<string, unknown>): Promise<Record<string, unknown> | boolean>;
  stopMessageLiveLocation(extra?: Record<string, unknown>): Promise<Record<string, unknown> | boolean>;
  banChatMember(chatId: number | string, userId: number, extra?: Record<string, unknown>): Promise<boolean>;
  unbanChatMember(chatId: number | string, userId: number, extra?: Record<string, unknown>): Promise<boolean>;
  restrictChatMember(chatId: number | string, userId: number, permissions: Record<string, unknown>, extra?: Record<string, unknown>): Promise<boolean>;
  promoteChatMember(chatId: number | string, userId: number, extra?: Record<string, unknown>): Promise<boolean>;
  setChatTitle(chatId: number | string, title: string): Promise<boolean>;
  setChatDescription(chatId: number | string, description: string, extra?: Record<string, unknown>): Promise<boolean>;
  exportChatInviteLink(chatId: number | string): Promise<string>;
  createChatInviteLink(chatId: number | string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
  revokeChatInviteLink(chatId: number | string, inviteLink: string): Promise<Record<string, unknown>>;
  approveChatJoinRequest(chatId: number | string, userId: number): Promise<boolean>;
  declineChatJoinRequest(chatId: number | string, userId: number): Promise<boolean>;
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
