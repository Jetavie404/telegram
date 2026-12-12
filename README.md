# Jetavie Telegram

**An event-driven, ESM-first Telegram Bot API library for Node.js.**

> Development release: v0.4.0 adds configurable group moderation. The public API may change before 1.0.0.

## Requirements

- Node.js 20+
- A Telegram bot token

## Installation

```bash
npm install @jetavie/telegram
```

## Quick start

```js
import { makeTelegramBot } from '@jetavie/telegram';

const bot = makeTelegramBot(process.env.BOT_TOKEN);

bot.on('message', async (message) => {
  if (message.text === '/start') {
    await bot.sendMessage(message.chat.id, 'Hello from Jetavie Telegram!');
  }

  if (message.text === '/ping') {
    await bot.sendMessage(message.chat.id, 'Pong!');
  }
});

bot.on('connection.update', ({ status }) => {
  console.log('Connection:', status);
});

bot.on('error', (error) => {
  console.error('Telegram error:', error.message);
});

await bot.startPolling();
```

Never commit your bot token or share it publicly. The library uses Node.js built-in `fetch`, `FormData`, and `Blob`; no runtime dependencies are required.

## Client options

```js
const bot = makeTelegramBot(token, {
  timeout: 30_000,
  // Optional custom fetch implementation (proxy, tests, instrumentation).
  fetch: globalThis.fetch,
  polling: {
    timeout: 25,
    retryDelay: 1_500
  }
});
```

## Middleware and context

```js
import { createModerationMiddleware } from '@jetavie/telegram';

bot.use(async (ctx, next) => {
  console.log(ctx.updateType, ctx.from?.id);
  await next();
});
bot.command('start', ctx => ctx.reply('Hello!'));
bot.command('ban', async ctx => {
  const userId = Number(ctx.match);
  if (Number.isInteger(userId)) await ctx.ban(userId);
});
bot.onText(/^hello$/i, ctx => ctx.reply('Hi!'));
bot.use(createModerationMiddleware({ welcome: true, left: true, afk: true }));
```

Context includes `ctx.update`, `ctx.message`, `ctx.chat`, `ctx.from`, `ctx.text`, `ctx.match`, `ctx.reply()`, `ctx.replyWithHTML()`, `ctx.deleteMessage()`, `ctx.answerCallbackQuery()`, `ctx.ban()`, `ctx.restrict()`, and `ctx.getChatMember()`. Middleware errors emit `middleware.error`. Welcome/left templates support `{first_name}`, `{last_name}`, `{username}`, `{user_id}`, and `{chat_title}`. AFK uses `/afk [reason]`, clears when the user next sends a message, and notifies when someone replies to an AFK user or uses a Telegram text-mention entity. AFK state is memory-only and resets on restart.

### Group moderation

All moderation actions are opt-in. Add only the rules you want, and make sure the bot has the required administrator permissions in the group.

```js
bot.use(createModerationMiddleware({
  welcome: true,
  left: true,
  afk: true,
  antiLink: {
    allowlist: ['example.com', 't.me/yourchannel'],
    skipAdmins: true,
    warningLimit: 3,
    muteDuration: 3600
  },
  antiFlood: {
    limit: 5,
    windowMs: 5000,
    skipAdmins: true,
    muteDuration: 60
  },
  ignoreUsers: [123456789]
}));
```

- `antiLink`: detects URL entities and common URL text, allows configured domains and their subdomains, then deletes disallowed-link messages and optionally warns.
- `antiFlood`: tracks each user's message rate in a rolling time window and deletes messages above the configured limit.
- `warningLimit` / `muteDuration`: when the warning threshold is reached, restricts the user for the configured number of seconds. Set `muteDuration: 0` to disable automatic muting.
- `skipAdmins`: checks the sender's group status before applying that rule. If the check fails, moderation is skipped.
- `ignoreUsers`: user IDs excluded from automated moderation.
- `getWarnings(chatId, userId)` and `resetWarnings(chatId, userId)`: inspect or clear warning counts on the middleware instance.

Warning counts, AFK status, and flood windows are currently stored in memory and reset when the process restarts. Anti-link and anti-flood are disabled unless configured.

## Events

The client emits update events such as `message`, `edited_message`, `channel_post`, `callback_query`, `inline_query`, `chat_member`, `my_chat_member`, `poll`, and `poll_answer`.

Other events:

- `updates`: raw Telegram update object
- `update`: update type and payload
- `connection.update`: connecting, connected, reconnecting, disconnected
- `error`: request or polling errors

## Bot commands and profile

```js
await bot.setMyCommands([
  { command: 'start', description: 'Start the bot' },
  { command: 'help', description: 'Show help' }
]);

const commands = await bot.getMyCommands();
await bot.setMyDescription('A bot powered by Jetavie Telegram');
await bot.setChatMenuButton({ menu_button: { type: 'commands' } });
```

The client also includes helpers for command scopes/languages, bot name and descriptions, default administrator rights, inline query answers, Web App query answers, and current bot settings. New or less common Bot API methods remain accessible through `bot.call(method, payload)`.

## Sending messages

```js
await bot.sendMessage(chatId, 'Hello!', {
  parse_mode: 'HTML',
  reply_markup: {
    inline_keyboard: [[
      { text: 'Open website', url: 'https://example.com' }
    ]]
  }
});
```

## File uploads

Use `InputFile` for local files, buffers, or blobs. Telegram's Bot API requires multipart/form-data for new file uploads.

```js
import { InputFile } from '@jetavie/telegram';

const photo = await InputFile.fromPath('./assets/photo.jpg');
await bot.sendPhoto(chatId, photo, { caption: 'Uploaded from disk' });

const document = InputFile.fromBuffer(
  Buffer.from('Hello Telegram'),
  'hello.txt',
  'text/plain'
);
await bot.sendDocument(chatId, document);

// Buffers and Blobs can also be passed directly. InputFile is recommended
// when you need to control the filename and MIME type.
await bot.sendPhoto(chatId, InputFile.fromBuffer(
  await (await import('node:fs/promises')).readFile('./assets/photo.jpg'),
  'photo.jpg',
  'image/jpeg'
));
```

You can also use `InputFile.fromBlob(blob, 'image.png')`. To download a Telegram file, use `await bot.downloadFile(fileId)` (returns a Buffer) or `await bot.getFileLink(fileId)`.

## Webhooks

`createWebhookHandler` creates a secure handler compatible with Node.js HTTP servers and frameworks that expose Node request/response objects.

```js
import { createServer } from 'node:http';
import { createWebhookHandler } from '@jetavie/telegram';

const handler = createWebhookHandler(bot, {
  path: '/telegram',
  secretToken: process.env.TELEGRAM_WEBHOOK_SECRET
});

createServer(handler).listen(3000);
await bot.setWebhook('https://your-domain.example/telegram', {
  secret_token: process.env.TELEGRAM_WEBHOOK_SECRET
});
```

Use HTTPS for the public webhook endpoint. Do not run long polling and webhooks at the same time. The handler checks the secret header, request method, content type, URL path, and body size.

## Helpers

- `sendMessage(chatId, text, extra)`
- `sendPhoto(chatId, photo, extra)`
- `sendDocument(chatId, document, extra)`
- `sendVideo(chatId, video, extra)`
- `sendAudio(chatId, audio, extra)`
- `sendAnimation(chatId, animation, extra)`
- `sendVoice(chatId, voice, extra)`
- `sendVideoNote(chatId, videoNote, extra)`, `sendSticker(chatId, sticker, extra)`
- `sendMediaGroup(chatId, media, extra)` (2–10 media items; supports attach:// uploads)
- `sendDice(chatId, extra)`, `stopPoll(chatId, messageId, extra)`
- `editMessageMedia(media, extra)`, `setMessageReaction(chatId, messageId, reaction, extra)`
- `sendLocation(chatId, latitude, longitude, extra)`
- `sendContact(chatId, phoneNumber, firstName, extra)`
- `sendVenue(chatId, latitude, longitude, title, address, extra)`
- `sendPoll(chatId, question, options, extra)`
- `sendChatAction(chatId, action, extra)`
- `forwardMessage(chatId, fromChatId, messageId, extra)`
- `copyMessage(chatId, fromChatId, messageId, extra)`
- `getChat(chatId)`, `getChatMember(chatId, userId)`, `getChatAdministrators(chatId)`
- `pinChatMessage(chatId, messageId, extra)`, `unpinChatMessage(chatId, messageId, extra)`
- `editMessageText(text, extra)`, `editMessageCaption(extra)`, `editMessageReplyMarkup(extra)`
- `getChatMemberCount(chatId)`, `getUserProfilePhotos(userId, extra)`, `leaveChat(chatId)`
- `banChatMember`, `unbanChatMember`, `restrictChatMember`, `promoteChatMember`
- `setChatTitle`, `setChatDescription`, invite-link and join-request helpers
- `editMessageLiveLocation`, `stopMessageLiveLocation`
- `deleteMessage(chatId, messageId)`
- `answerCallbackQuery(callbackQueryId, extra)`
- `getMe()`, `getFile(fileId)`
- `setWebhook(url, extra)`, `deleteWebhook(extra)`, `getWebhookInfo()`
- `call(method, payload)` for other Bot API methods

Stop long polling with `await bot.stopPolling()`. `startPolling()` runs until stopped, so normally call it at the end of your app entry point. Long polling and webhooks are mutually exclusive on Telegram: remove an active webhook with `deleteWebhook()` before starting polling. See the [official Bot API documentation](https://core.telegram.org/bots/api#getting-updates).

## Development status

| Component | Status |
| --- | --- |
| ESM package foundation | Implemented |
| Telegram API request client | Implemented |
| Long polling | Implemented with reconnect handling and state-change events |
| Update event dispatch | Initial implementation (forwards new update types too) |
| Common message and chat helpers | Implemented |
| TypeScript declarations | Initial implementation |
| Automated unit tests | Initial implementation |
| Webhook handler | Initial implementation |
| Multipart file uploads (path, Buffer, Blob, including media groups) | Implemented |
| File downloads | Implemented with timeout and abort support |
| Chat administration and invite links | Common helpers implemented |
| Custom fetch injection | Implemented |
| Integration tests against Telegram | Planned |

## License

MIT © Jetavie404
