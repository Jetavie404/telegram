import { EventEmitter } from 'node:events';
import { TelegramError, TelegramNetworkError } from './errors.js';
import { InputFile, buildRequestBody } from './input-file.js';
import { createContext, composeMiddleware } from './middleware.js';

const API_BASE = 'https://api.telegram.org';

export class TelegramClient extends EventEmitter {
  constructor(token, options = {}) {
    super();
    if (!token || typeof token !== 'string') {
      throw new TypeError('A valid Telegram bot token is required.');
    }

    this.token = token;
    const apiRoot = options.apiRoot ?? API_BASE;
    if (typeof apiRoot !== 'string' || !/^https?:\/\//i.test(apiRoot)) {
      throw new TypeError('apiRoot must be a valid HTTP(S) URL.');
    }
    const timeout = options.timeout ?? 30_000;
    if (!Number.isInteger(timeout) || timeout < 1) {
      throw new RangeError('timeout must be a positive integer in milliseconds.');
    }
    if (options.fetch !== undefined && typeof options.fetch !== 'function') {
      throw new TypeError('fetch must be a function.');
    }
    this.fetch = options.fetch ?? globalThis.fetch;
    this.options = {
      ...options,
      apiRoot: apiRoot.replace(/\/$/, ''),
      timeout,
      polling: options.polling ?? {}
    };
    this.offset = 0;
    this.polling = false;
    this.pollingTask = null;
    this.abortController = null;
    this.recentUpdateIds = new Set();
    this.connectionStatus = 'disconnected';
    this.middleware = [];
  }

  async call(method, payload = {}, options = {}) {
    const url = `${this.options.apiRoot}/bot${this.token}/${method}`;
    const controller = new AbortController();
    const abortFromExternal = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) controller.abort(options.signal.reason);
    else options.signal?.addEventListener('abort', abortFromExternal, { once: true });
    const timeout = setTimeout(() => controller.abort(), options.timeout ?? this.options.timeout);

    try {
      const requestBody = await buildRequestBody(payload);
      const headers = requestBody instanceof FormData
        ? undefined
        : { 'content-type': 'application/json' };
      const response = await this.fetch(url, {
        method: 'POST',
        headers,
        body: requestBody,
        signal: controller.signal
      });

      let data;
      try {
        data = await response.json();
      } catch {
        throw new TelegramNetworkError(`Telegram returned an invalid response for ${method}.`);
      }

      if (!response.ok || !data.ok) {
        throw new TelegramError(data.description ?? `Telegram API request failed: ${method}`, {
          code: data.error_code ?? response.status,
          description: data.description,
          parameters: data.parameters,
          method
        });
      }

      return data.result;
    } catch (error) {
      if (error instanceof TelegramError || error instanceof TelegramNetworkError) throw error;
      throw new TelegramNetworkError(
        error.name === 'AbortError' ? `Request timed out: ${method}` : error.message,
        { cause: error }
      );
    } finally {
      clearTimeout(timeout);
      options.signal?.removeEventListener('abort', abortFromExternal);
    }
  }

  #setConnectionStatus(status, error) {
    if (this.connectionStatus === status) return;
    this.connectionStatus = status;
    this.emit('connection.update', error ? { status, error } : { status });
  }

  async logOut() { return this.call('logOut'); }
  async close() { return this.call('close'); }
  async setMyCommands(commands, extra = {}) {
    if (!Array.isArray(commands) || commands.length > 100) throw new TypeError('commands must be an array containing at most 100 items.');
    return this.call('setMyCommands', { commands, ...extra });
  }
  async getMyCommands(extra = {}) { return this.call('getMyCommands', extra); }
  async deleteMyCommands(extra = {}) { return this.call('deleteMyCommands', extra); }
  async setMyName(name, extra = {}) { return this.call('setMyName', { name, ...extra }); }
  async getMyName(extra = {}) { return this.call('getMyName', extra); }
  async setMyDescription(description, extra = {}) { return this.call('setMyDescription', { description, ...extra }); }
  async getMyDescription(extra = {}) { return this.call('getMyDescription', extra); }
  async setMyShortDescription(shortDescription, extra = {}) { return this.call('setMyShortDescription', { short_description: shortDescription, ...extra }); }
  async getMyShortDescription(extra = {}) { return this.call('getMyShortDescription', extra); }
  async setChatMenuButton(extra = {}) { return this.call('setChatMenuButton', extra); }
  async getChatMenuButton(extra = {}) { return this.call('getChatMenuButton', extra); }
  async setMyDefaultAdministratorRights(extra = {}) { return this.call('setMyDefaultAdministratorRights', extra); }
  async getMyDefaultAdministratorRights(extra = {}) { return this.call('getMyDefaultAdministratorRights', extra); }
  async answerInlineQuery(inlineQueryId, results, extra = {}) {
    if (!Array.isArray(results)) throw new TypeError('Inline query results must be an array.');
    return this.call('answerInlineQuery', { inline_query_id: inlineQueryId, results, ...extra });
  }
  async answerWebAppQuery(webAppQueryId, result) { return this.call('answerWebAppQuery', { web_app_query_id: webAppQueryId, result }); }
  async setMySettings(settings = {}) { return this.call('setMySettings', settings); }

  use(middleware) {
    if (typeof middleware !== 'function') throw new TypeError('Middleware must be a function.');
    this.middleware.push(middleware);
    return this;
  }

  command(name, handler) {
    if (typeof name !== 'string' || !/^[a-z0-9_]+$/i.test(name)) throw new TypeError('Invalid command name.');
    if (typeof handler !== 'function') throw new TypeError('Command handler must be a function.');
    return this.use(async (ctx, next) => {
      if (ctx.updateType !== 'message' || !ctx.text) return next();
      const match = ctx.text.match(new RegExp('^/(' + name + ')(?:@\\w+)?(?:\\s|$)', 'i'));
      if (!match) return next();
      ctx.match = ctx.text.slice(match[0].length).trim();
      return handler(ctx, next);
    });
  }

  onText(pattern, handler) {
    if (!(pattern instanceof RegExp) || typeof handler !== 'function') throw new TypeError('onText requires a RegExp and a handler.');
    return this.use((ctx, next) => {
      if (ctx.updateType !== 'message' || !ctx.text) return next();
      const match = ctx.text.match(pattern);
      if (!match) return next();
      ctx.match = match;
      return handler(ctx, next);
    });
  }

  async getMe() {
    return this.call('getMe');
  }

  async getUpdates(payload = {}) {
    return this.call('getUpdates', payload);
  }

  async sendMessage(chatId, text, extra = {}) {
    if (typeof text !== 'string' || !text.length) {
      throw new TypeError('Message text must be a non-empty string.');
    }
    return this.call('sendMessage', { chat_id: chatId, text, ...extra });
  }

  async sendDice(chatId, extra = {}) {
    return this.call('sendDice', { chat_id: chatId, ...extra });
  }

  async sendPhoto(chatId, photo, extra = {}) {
    return this.call('sendPhoto', { chat_id: chatId, photo, ...extra });
  }

  async sendDocument(chatId, document, extra = {}) {
    return this.call('sendDocument', { chat_id: chatId, document, ...extra });
  }

  async sendVideo(chatId, video, extra = {}) {
    return this.call('sendVideo', { chat_id: chatId, video, ...extra });
  }

  async sendAudio(chatId, audio, extra = {}) {
    return this.call('sendAudio', { chat_id: chatId, audio, ...extra });
  }

  async sendAnimation(chatId, animation, extra = {}) {
    return this.call('sendAnimation', { chat_id: chatId, animation, ...extra });
  }

  async sendVoice(chatId, voice, extra = {}) {
    return this.call('sendVoice', { chat_id: chatId, voice, ...extra });
  }

  async sendVideoNote(chatId, videoNote, extra = {}) {
    return this.call('sendVideoNote', { chat_id: chatId, video_note: videoNote, ...extra });
  }

  async sendSticker(chatId, sticker, extra = {}) {
    return this.call('sendSticker', { chat_id: chatId, sticker, ...extra });
  }

  async stopPoll(chatId, messageId, extra = {}) {
    return this.call('stopPoll', { chat_id: chatId, message_id: messageId, ...extra });
  }

  async editMessageMedia(media, extra = {}) {
    return this.call('editMessageMedia', { media, ...extra });
  }

  async setMessageReaction(chatId, messageId, reaction, extra = {}) {
    return this.call('setMessageReaction', {
      chat_id: chatId, message_id: messageId, reaction, ...extra
    });
  }

  async sendMediaGroup(chatId, media, extra = {}) {
    if (!Array.isArray(media) || media.length < 2 || media.length > 10) {
      throw new TypeError('A media group must contain between 2 and 10 items.');
    }
    return this.call('sendMediaGroup', { chat_id: chatId, media, ...extra });
  }


  async sendLocation(chatId, latitude, longitude, extra = {}) {
    return this.call('sendLocation', {
      chat_id: chatId, latitude, longitude, ...extra
    });
  }

  async sendChatAction(chatId, action, extra = {}) {
    return this.call('sendChatAction', { chat_id: chatId, action, ...extra });
  }

  async sendContact(chatId, phoneNumber, firstName, extra = {}) {
    return this.call('sendContact', {
      chat_id: chatId, phone_number: phoneNumber, first_name: firstName, ...extra
    });
  }

  async sendVenue(chatId, latitude, longitude, title, address, extra = {}) {
    return this.call('sendVenue', {
      chat_id: chatId, latitude, longitude, title, address, ...extra
    });
  }

  async sendPoll(chatId, question, options, extra = {}) {
    if (!Array.isArray(options) || options.length < 2) {
      throw new TypeError('A poll must contain at least two options.');
    }
    return this.call('sendPoll', { chat_id: chatId, question, options, ...extra });
  }

  async forwardMessage(chatId, fromChatId, messageId, extra = {}) {
    return this.call('forwardMessage', {
      chat_id: chatId, from_chat_id: fromChatId, message_id: messageId, ...extra
    });
  }

  async copyMessage(chatId, fromChatId, messageId, extra = {}) {
    return this.call('copyMessage', {
      chat_id: chatId, from_chat_id: fromChatId, message_id: messageId, ...extra
    });
  }

  async editMessageLiveLocation(latitude, longitude, extra = {}) {
    return this.call('editMessageLiveLocation', { latitude, longitude, ...extra });
  }

  async stopMessageLiveLocation(extra = {}) {
    return this.call('stopMessageLiveLocation', extra);
  }

  async banChatMember(chatId, userId, extra = {}) {
    return this.call('banChatMember', { chat_id: chatId, user_id: userId, ...extra });
  }

  async unbanChatMember(chatId, userId, extra = {}) {
    return this.call('unbanChatMember', { chat_id: chatId, user_id: userId, ...extra });
  }

  async restrictChatMember(chatId, userId, permissions, extra = {}) {
    return this.call('restrictChatMember', {
      chat_id: chatId, user_id: userId, permissions, ...extra
    });
  }

  async promoteChatMember(chatId, userId, extra = {}) {
    return this.call('promoteChatMember', { chat_id: chatId, user_id: userId, ...extra });
  }

  async setChatTitle(chatId, title) {
    return this.call('setChatTitle', { chat_id: chatId, title });
  }

  async setChatDescription(chatId, description, extra = {}) {
    return this.call('setChatDescription', { chat_id: chatId, description, ...extra });
  }

  async exportChatInviteLink(chatId) {
    return this.call('exportChatInviteLink', { chat_id: chatId });
  }

  async createChatInviteLink(chatId, extra = {}) {
    return this.call('createChatInviteLink', { chat_id: chatId, ...extra });
  }

  async revokeChatInviteLink(chatId, inviteLink) {
    return this.call('revokeChatInviteLink', { chat_id: chatId, invite_link: inviteLink });
  }

  async approveChatJoinRequest(chatId, userId) {
    return this.call('approveChatJoinRequest', { chat_id: chatId, user_id: userId });
  }

  async declineChatJoinRequest(chatId, userId) {
    return this.call('declineChatJoinRequest', { chat_id: chatId, user_id: userId });
  }

  async getChat(chatId) {
    return this.call('getChat', { chat_id: chatId });
  }

  async getChatMember(chatId, userId) {
    return this.call('getChatMember', { chat_id: chatId, user_id: userId });
  }

  async getChatAdministrators(chatId) {
    return this.call('getChatAdministrators', { chat_id: chatId });
  }

  async pinChatMessage(chatId, messageId, extra = {}) {
    return this.call('pinChatMessage', {
      chat_id: chatId, message_id: messageId, ...extra
    });
  }

  async unpinChatMessage(chatId, messageId, extra = {}) {
    return this.call('unpinChatMessage', {
      chat_id: chatId, message_id: messageId, ...extra
    });
  }

  async editMessageCaption(extra = {}) {
    return this.call('editMessageCaption', extra);
  }

  async editMessageReplyMarkup(extra = {}) {
    return this.call('editMessageReplyMarkup', extra);
  }

  async getChatMemberCount(chatId) {
    return this.call('getChatMemberCount', { chat_id: chatId });
  }

  async getUserProfilePhotos(userId, extra = {}) {
    return this.call('getUserProfilePhotos', { user_id: userId, ...extra });
  }

  async leaveChat(chatId) {
    return this.call('leaveChat', { chat_id: chatId });
  }

  async editMessageText(text, extra = {}) {
    return this.call('editMessageText', { text, ...extra });
  }

  async deleteMessage(chatId, messageId) {
    return this.call('deleteMessage', { chat_id: chatId, message_id: messageId });
  }

  async answerCallbackQuery(callbackQueryId, extra = {}) {
    return this.call('answerCallbackQuery', {
      callback_query_id: callbackQueryId, ...extra
    });
  }

  async getFile(fileId) {
    return this.call('getFile', { file_id: fileId });
  }

  async getFileLink(fileId) {
    const file = await this.getFile(fileId);
    if (!file.file_path) throw new TelegramError('Telegram did not return a file_path.');
    return `${this.options.apiRoot.replace(/\/$/, '')}/file/bot${this.token}/${file.file_path}`;
  }

  async downloadFile(fileId, options = {}) {
    const url = await this.getFileLink(fileId);
    const controller = new AbortController();
    const timeout = options.timeout ?? this.options.timeout;
    if (!Number.isInteger(timeout) || timeout < 1) {
      throw new RangeError('download timeout must be a positive integer in milliseconds.');
    }
    const timer = setTimeout(() => controller.abort(), timeout);
    const abort = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) controller.abort(options.signal.reason);
    else options.signal?.addEventListener('abort', abort, { once: true });
    try {
      const response = await this.fetch(url, {
        signal: controller.signal,
        headers: options.headers
      });
      if (!response.ok) {
        throw new TelegramNetworkError(`File download failed with HTTP ${response.status}.`);
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (error instanceof TelegramNetworkError) throw error;
      throw new TelegramNetworkError(
        error.name === 'AbortError' ? 'File download timed out or was aborted.' : 'File download failed.',
        { cause: error }
      );
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  }

  processUpdate(update) {
    if (!update || !Number.isInteger(update.update_id)) {
      throw new TypeError('A valid Telegram Update object is required.');
    }
    if (this.recentUpdateIds.has(update.update_id)) return false;

    this.recentUpdateIds.add(update.update_id);
    if (this.recentUpdateIds.size > 2_048) {
      const oldest = this.recentUpdateIds.values().next().value;
      this.recentUpdateIds.delete(oldest);
    }

    this.emit('updates', update);
    this.#dispatchUpdate(update);
    if (this.middleware.length) {
      const chain = [...this.middleware];
      void composeMiddleware(chain)(createContext(this, update))
        .catch(error => this.emit('middleware.error', error, update));
    }
    return true;
  }

  async getWebhookInfo() {
    return this.call('getWebhookInfo');
  }

  async setWebhook(url, extra = {}) {
    return this.call('setWebhook', { url, ...extra });
  }

  async deleteWebhook(extra = {}) {
    return this.call('deleteWebhook', extra);
  }

  async startPolling(options = {}) {
    if (this.polling) return this.pollingTask;

    this.polling = true;
    this.abortController = new AbortController();
    const config = {
      timeout: 25,
      retryDelay: 1_500,
      allowedUpdates: undefined,
      limit: 100,
      ...this.options.polling,
      ...options
    };
    if (!Number.isInteger(config.timeout) || config.timeout < 0 || config.timeout > 50) {
      this.polling = false;
      throw new RangeError('Polling timeout must be an integer between 0 and 50 seconds.');
    }
    if (!Number.isInteger(config.retryDelay) || config.retryDelay < 100) {
      this.polling = false;
      throw new RangeError('Polling retryDelay must be at least 100 milliseconds.');
    }
    if (!Number.isInteger(config.limit) || config.limit < 1 || config.limit > 100) {
      this.polling = false;
      throw new RangeError('Polling limit must be an integer between 1 and 100.');
    }
    if (config.allowedUpdates !== undefined && !Array.isArray(config.allowedUpdates)) {
      this.polling = false;
      throw new TypeError('Polling allowedUpdates must be an array of update type strings.');
    }

    this.pollingTask = (async () => {
      this.#setConnectionStatus('connecting');

      try {
        while (this.polling) {
          try {
            const updates = await this.call('getUpdates', {
              offset: this.offset,
              timeout: config.timeout,
              limit: config.limit,
              allowed_updates: config.allowedUpdates
            }, { timeout: (config.timeout + 10) * 1000, signal: this.abortController.signal });

            for (const update of updates) {
              this.processUpdate(update);
              this.offset = Math.max(this.offset, update.update_id + 1);
            }

            if (this.polling) this.#setConnectionStatus('connected');
          } catch (error) {
            if (!this.polling || error.name === 'AbortError') break;
            const permanentApiError = error instanceof TelegramError
              && ![420, 429].includes(error.code)
              && error.code < 500;
            if (permanentApiError) {
              this.emit('polling.error', error);
              break;
            }
            this.#setConnectionStatus('reconnecting', error);
            if (this.listenerCount('error') > 0) this.emit('error', error);
            else this.emit('polling.error', error);
            const retryAfter = error instanceof TelegramError
              ? error.parameters?.retry_after
              : undefined;
            const delay = Math.max(config.retryDelay, Number(retryAfter ?? 0) * 1000);
            await new Promise(resolve => {
              let timer;
              const done = () => {
                if (timer) clearTimeout(timer);
                this.abortController?.signal.removeEventListener('abort', stop);
                resolve();
              };
              const stop = () => done();
              timer = setTimeout(done, delay);
              if (this.abortController?.signal.aborted) {
                done();
              } else {
                this.abortController?.signal.addEventListener('abort', stop, { once: true });
              }
            });
          }
        }
      } finally {
        this.polling = false;
        this.#setConnectionStatus('disconnected');
      }
    })();

    return this.pollingTask;
  }

  #dispatchUpdate(update) {
    // Telegram adds update types over time. Dispatch every actual payload key
    // instead of maintaining a list that can become outdated.
    for (const [type, data] of Object.entries(update)) {
      if (type === 'update_id' || data == null) continue;
      this.emit(type, data);
      this.emit('update', { type, data, update });
    }
  }

  async stopPolling() {
    this.polling = false;
    this.abortController?.abort();
    await this.pollingTask?.catch(() => {});
  }
}
