import test from 'node:test';
import assert from 'node:assert/strict';
import { TelegramClient, TelegramError, TelegramNetworkError, makeTelegramBot } from '../src/index.js';

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('factory creates a TelegramClient', () => {
  const bot = makeTelegramBot('123:test');
  assert.ok(bot instanceof TelegramClient);
});

test('sendMessage posts Telegram-compatible JSON and returns result', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ ok: true, result: { message_id: 7 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };

  const bot = new TelegramClient('123:test');
  const result = await bot.sendMessage(42, 'Hello', { parse_mode: 'HTML' });

  assert.deepEqual(result, { message_id: 7 });
  assert.equal(request.url, 'https://api.telegram.org/bot123:test/sendMessage');
  assert.deepEqual(JSON.parse(request.options.body), {
    chat_id: 42,
    text: 'Hello',
    parse_mode: 'HTML'
  });
});

test('Telegram API errors become TelegramError instances', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    ok: false,
    error_code: 400,
    description: 'Bad Request'
  }), { status: 400 });

  const bot = new TelegramClient('123:test');
  await assert.rejects(
    bot.getMe(),
    error => error instanceof TelegramError && error.code === 400 && error.method === 'getMe'
  );
});

test('invalid JSON responses become TelegramNetworkError instances', async () => {
  globalThis.fetch = async () => new Response('not-json', { status: 200 });

  const bot = new TelegramClient('123:test');
  await assert.rejects(bot.getMe(), TelegramNetworkError);
});

test('sendMessage validates message text', async () => {
  const bot = new TelegramClient('123:test');
  await assert.rejects(bot.sendMessage(42, ''), TypeError);
});
