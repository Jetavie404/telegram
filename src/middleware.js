const DEFAULT_WELCOME = 'Welcome, {first_name}! 👋';
const DEFAULT_LEFT = 'Goodbye, {first_name}.';
const RESTRICTED_PERMISSIONS = {
  can_send_messages: false,
  can_send_audios: false,
  can_send_documents: false,
  can_send_photos: false,
  can_send_videos: false,
  can_send_video_notes: false,
  can_send_voice_notes: false,
  can_send_polls: false,
  can_send_other_messages: false,
  can_add_web_page_previews: false
};

function format(template, user, chat) {
  if (typeof template === 'function') return template(user, chat);
  return String(template).replaceAll('{first_name}', user.first_name ?? '')
    .replaceAll('{last_name}', user.last_name ?? '')
    .replaceAll('{username}', user.username ? '@' + user.username : '')
    .replaceAll('{user_id}', String(user.id ?? ''))
    .replaceAll('{chat_title}', chat?.title ?? '');
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getLinks(message, text) {
  const links = [];
  for (const entity of message.entities ?? message.caption_entities ?? []) {
    if (entity.type === 'url' || entity.type === 'text_link') {
      links.push(entity.type === 'text_link'
        ? entity.url
        : text.slice(entity.offset, entity.offset + entity.length));
    }
  }
  for (const match of text.matchAll(/(?:https?:\/\/|www\.|t\.me\/)[^\\s<>()]+/gi)) {
    links.push(match[0].replace(/[.,!?;:]+$/, ''));
  }
  return [...new Set(links)];
}

function isAllowedLink(link, allowlist = []) {
  let host;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(link) ? link : 'https://' + link.replace(/^\/\//, '')).hostname.toLowerCase();
  } catch {
    return false;
  }
  return allowlist.some(item => {
    const domain = String(item).toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    return host === domain || host.endsWith('.' + domain);
  });
}

export function createContext(bot, update) {
  const updateType = Object.keys(update).find(key => key !== 'update_id');
  const payload = updateType ? update[updateType] : undefined;
  const message = payload && (payload.message_id ? payload : payload.message ?? payload.edited_message ?? payload.channel_post);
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

/**
 * Opt-in group automation. Anti-link, anti-flood and warning enforcement are
 * disabled unless explicitly configured. Warning and flood state is in-memory.
 */
export function createModerationMiddleware(options = {}) {
  const welcome = options.welcome ?? false;
  const left = options.left ?? false;
  const afk = options.afk ?? false;
  const afkUsers = new Map();
  const warnings = new Map();
  const flood = new Map();
  const afkCommand = typeof afk === 'object' ? (afk.command ?? 'afk') : 'afk';
  const afkMatcher = new RegExp('^\\/(' + escapeRegExp(afkCommand) + ')(?:@\\w+)?(?:\\s|$)', 'i');
  const skipUsers = new Set((options.ignoreUsers ?? []).map(String));

  async function shouldSkip(ctx, config) {
    if (!ctx.from || skipUsers.has(String(ctx.from.id))) return true;
    if (!config?.skipAdmins) return false;
    try {
      const member = await ctx.getChatMember(ctx.from.id);
      return ['creator', 'administrator'].includes(member.status);
    } catch (error) {
      // Fail closed for moderation: if admin status cannot be checked, do not act.
      return true;
    }
  }

  async function warn(ctx, config, reason) {
    const key = String(ctx.chat.id) + ':' + String(ctx.from.id);
    const count = (warnings.get(key) ?? 0) + 1;
    warnings.set(key, count);
    const limit = Math.max(1, Number(config.warningLimit ?? 3));
    await ctx.reply((config.warningMessage ?? '⚠️ Warning {count}/{limit}: {reason}')
      .replaceAll('{count}', String(count))
      .replaceAll('{limit}', String(limit))
      .replaceAll('{reason}', reason));
    if (count >= limit && config.muteDuration > 0) {
      await ctx.restrict(ctx.from.id, RESTRICTED_PERMISSIONS, {
        until_date: Math.floor(Date.now() / 1000) + Math.floor(config.muteDuration)
      });
      warnings.delete(key);
      if (config.muteMessage !== false) await ctx.reply(config.muteMessage ?? '🔇 User has been muted after reaching the warning limit.');
    }
    return count;
  }

  const middleware = async function moderationMiddleware(ctx, next) {
    const chatId = ctx.chat?.id;
    const message = ctx.message;
    const isGroup = ctx.chat && ['group', 'supergroup'].includes(ctx.chat.type);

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
      if (afkMatcher.test(text)) {
        const reason = text.replace(afkMatcher, '').trim();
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

    if (isGroup && message && ctx.from && !message.from?.is_bot) {
      const linkConfig = options.antiLink;
      if (linkConfig) {
        const config = linkConfig === true ? {} : linkConfig;
        if (!(await shouldSkip(ctx, config))) {
          const links = getLinks(message, ctx.text);
          const disallowed = links.some(link => !isAllowedLink(link, config.allowlist ?? []));
          if (disallowed) {
            if (config.deleteMessage !== false) await ctx.deleteMessage();
            if (config.warn !== false) await warn(ctx, config, 'Links are not allowed.');
            if (config.stop !== false) return;
          }
        }
      }

      const floodConfig = options.antiFlood;
      if (floodConfig) {
        const config = floodConfig === true ? {} : floodConfig;
        if (!(await shouldSkip(ctx, config))) {
          const key = String(chatId) + ':' + String(ctx.from.id);
          const now = Date.now();
          const windowMs = Math.max(1000, Number(config.windowMs ?? 5000));
          const limit = Math.max(2, Number(config.limit ?? 5));
          const timestamps = (flood.get(key) ?? []).filter(time => now - time < windowMs);
          timestamps.push(now);
          flood.set(key, timestamps);
          if (timestamps.length > limit) {
            if (config.deleteMessage !== false) await ctx.deleteMessage();
            if (config.muteDuration > 0) {
              await ctx.restrict(ctx.from.id, RESTRICTED_PERMISSIONS, {
                until_date: Math.floor(now / 1000) + Math.floor(config.muteDuration)
              });
            }
            if (config.stop !== false) return;
          }
        }
      }
    }

    return next();
  };

  middleware.getWarnings = (chatId, userId) => warnings.get(String(chatId) + ':' + String(userId)) ?? 0;
  middleware.resetWarnings = (chatId, userId) => warnings.delete(String(chatId) + ':' + String(userId));
  return middleware;
}
