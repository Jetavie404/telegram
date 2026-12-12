# Jetavie Telegram

**An event-driven, ESM-first Telegram Bot API library for Node.js.**

> Early development: this is an initial foundation release. The public API may change before 1.0.0.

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

Never commit your bot token or share it publicly.

## Client options

```js
const bot = makeTelegramBot(token, {
  timeout: 30_000,
  polling: {
    timeout: 25,
    retryDelay: 1_500
  }
});
```

## Events

The client emits update events such as `message`, `edited_message`, `channel_post`, `callback_query`, `inline_query`, `chat_member`, `my_chat_member`, `poll`, and `poll_answer`.

Other events:

- `updates`: raw Telegram update object
- `update`: update type and payload
- `connection.update`: connecting, connected, reconnecting, disconnected
- `error`: request or polling errors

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

## Helpers

- `sendMessage(chatId, text, extra)`
- `sendPhoto(chatId, photo, extra)`
- `sendDocument(chatId, document, extra)`
- `sendVideo(chatId, video, extra)`
- `sendAudio(chatId, audio, extra)`
- `sendAnimation(chatId, animation, extra)`
- `sendVoice(chatId, voice, extra)`
- `sendLocation(chatId, latitude, longitude, extra)`
- `sendChatAction(chatId, action, extra)`
- `editMessageText(text, extra)`
- `deleteMessage(chatId, messageId)`
- `answerCallbackQuery(callbackQueryId, extra)`
- `getMe()`, `getFile(fileId)`
- `setWebhook(url, extra)`, `deleteWebhook(extra)`
- `call(method, payload)` for other Bot API methods

Stop long polling with `await bot.stopPolling()`.

## Development status

| Component | Status |
| --- | --- |
| ESM package foundation | Implemented |
| Telegram API request client | Implemented |
| Long polling | Initial implementation |
| Update event dispatch | Initial implementation |
| Common message helpers | Implemented |
| Webhook receiver | Planned |
| File/stream uploads | Planned |
| TypeScript declarations | Planned |
| Automated integration tests | Planned |

## License

MIT © Jetavie404
