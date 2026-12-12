const DEFAULT_WELCOME = 'Welcome, {first_name}! 👋';
const DEFAULT_LEFT = 'Goodbye, {first_name}.';

function format(template, user, chat) {
  if (typeof template === 'function') return template(user, chat);
  return String(template).replaceAll('{first_name}', user.first_name ?? '')
    .replaceAll('{last_name}', user.last_name ?? '')
    .replaceAll('{username}', user.username ? '@' + user.username : '')
    .replaceAll('{user_id}', String(user.id ?? ''))
    .replaceAll('{chat_title}', chat.title ?? '');
}

export function createContext(bot, update) {
  const updateType = Object.keys(update).find(key => key !== 'update_id');
  const payload = updateType ? update[updateType] : undefined;
  const message = payload && (payload.message_id ? payload : payload.message ?? payload.edited_message);
  const callbackQuery = update.callback_query;
  const chat = message?.chat ?? callbackQuery?.message?.chat ?? payload?.chat;
  const from = message?.from ?? callbackQuery?.from ?? payload?.from;
  const text = message?.text ?? message?.caption ?? '';
  return {
    bot, update, updateType, payload, message, callbackQuery, chat, from, text, match: null,
    reply(value, extra = {}) {
      if (!chat?.id) throw new Error('This update does not contain a chat.');
      return bot.sendMessage(chat.id, value, {
        ...(message?.message_id ? { reply_to_message_id: message.message_id } : {}), ...extra
      });
    },
    replyWithHTML(value, extra = {}) { return this.reply(value, { parse_mode: 'HTML', ...extra }); },
    deleteMessage() {
      if (!chat?.id || !message?.message_id) throw new Error('This update has no deletable message.');
      return bot.deleteMessage(chat.id, message.message_id);
    },
    answerCallbackQuery(extra = {}) {
      if (!callbackQuery?.id) throw new Error('This update is not a callback query.');
      return bot.answerCallbackQuery(callbackQuery.id, extra);
    },
    ban(userId, extra = {}) {
      if (!chat?.id) throw new Error('This update does not contain a chat.');
      return bot.banChatMember(chat.id, userId, extra);
    },
    restrict(userId, permissions, extra = {}) {
      if (!chat?.id) throw new Error('This update does not contain a chat.');
      return bot.restrictChatMember(chat.id, userId, permissions, extra);
    },
    getChatMember(userId) {
      if (!chat?.id) throw new Error('This update does not contain a chat.');
      return bot.getChatMember(chat.id, userId);
    }
  };
}

export function composeMiddleware(middleware) {
  return async function run(ctx) {
    let last = -1;
    async function dispatch(index) {
      if (index <= last) throw new Error('next() called more than once.');
      last = index;
      const fn = middleware[index];
      if (fn) return fn(ctx, () => dispatch(index + 1));
    }
    return dispatch(0);
  };
}

export function createModerationMiddleware(options = {}) {
  const welcome = options.welcome ?? false;
  const left = options.left ?? false;
  const afk = options.afk ?? false;
  const afkUsers = new Map();
  const command = typeof afk === 'object' ? (afk.command ?? 'afk') : 'afk';

  return async function moderationMiddleware(ctx, next) {
    const chatId = ctx.chat?.id;
    const message = ctx.message;

    if (welcome && ctx.updateType === 'message' && Array.isArray(message?.new_chat_members)) {
      for (const user of message.new_chat_members) {
        if (user.is_bot && options.welcomeBots === false) continue;
        const template = typeof welcome === 'string' || typeof welcome === 'function'
          ? welcome : (options.welcomeMessage ?? DEFAULT_WELCOME);
        const value = format(template, user, ctx.chat);
        if (value) await ctx.reply(value);
      }
    }

    if (left && ctx.updateType === 'message' && message?.left_chat_member) {
      const template = typeof left === 'string' || typeof left === 'function'
        ? left : (options.leftMessage ?? DEFAULT_LEFT);
      const value = format(template, message.left_chat_member, ctx.chat);
      if (value) await ctx.reply(value);
    }

    if (afk && chatId && message && ctx.from) {
      const key = id => String(chatId) + ':' + String(id);
      const text = ctx.text.trim();
      const matcher = new RegExp('^/(?:' + command + ')(?:@\\w+)?(?:\\s|$)', 'i');

      if (matcher.test(text)) {
        const reason = text.replace(matcher, '').trim();
        afkUsers.set(key(ctx.from.id), { user: ctx.from, reason, since: Date.now() });
        await ctx.reply(reason
          ? '💤 ' + (ctx.from.first_name ?? 'User') + ' is now AFK: ' + reason
          : '💤 ' + (ctx.from.first_name ?? 'User') + ' is now AFK.');
        return;
      }

      if (afkUsers.has(key(ctx.from.id))) {
        afkUsers.delete(key(ctx.from.id));
        await ctx.reply('👋 Welcome back, ' + (ctx.from.first_name ?? 'there') + '! Your AFK status has been cleared.');
      }

      const mentioned = new Set((message.entities ?? [])
        .filter(entity => entity.type === 'text_mention' && entity.user)
        .map(entity => entity.user.id));
      if (message.reply_to_message?.from) mentioned.add(message.reply_to_message.from.id);

      for (const userId of mentioned) {
        const entry = afkUsers.get(key(userId));
        if (!entry) continue;
        const elapsed = Math.floor((Date.now() - entry.since) / 60000);
        await ctx.reply('💤 ' + (entry.user.first_name ?? 'This user') + ' is AFK'
          + (entry.reason ? ': ' + entry.reason : '.') + ' (for ' + elapsed + 'm)');
      }
    }

    return next();
  };
}
