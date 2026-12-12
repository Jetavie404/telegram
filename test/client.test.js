import test from 'node:test';
import assert from 'node:assert/strict';
import { TelegramClient, TelegramError, TelegramNetworkError, makeTelegramBot, createModerationMiddleware } from '../src/index.js';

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


test('InputFile uploads use multipart/form-data with attach references', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ ok: true, result: { message_id: 8 } }), { status: 200 });
  };

  const { InputFile } = await import('../src/index.js');
  const bot = new TelegramClient('123:test');
  await bot.sendDocument(42, InputFile.fromBuffer(Buffer.from('hello'), 'hello.txt', 'text/plain'));

  assert.ok(request.options.body instanceof FormData);
  assert.equal(request.options.headers, undefined);
  assert.equal(request.options.body.get('document'), 'attach://file0');
  assert.equal(request.options.body.get('file0').name, 'hello.txt');
  assert.equal(await request.options.body.get('file0').text(), 'hello');
});

test('processUpdate dispatches an update once and ignores duplicate update ids', () => {
  const bot = new TelegramClient('123:test');
  let received = 0;
  bot.on('message', () => received++);
  const update = { update_id: 99, message: { text: 'hello' } };

  assert.equal(bot.processUpdate(update), true);
  assert.equal(bot.processUpdate(update), false);
  assert.equal(received, 1);
});

test('webhook handler validates secret and dispatches valid updates', async () => {
  const { createWebhookHandler } = await import('../src/index.js');
  const bot = new TelegramClient('123:test');
  let received = 0;
  bot.on('message', () => received++);
  const handler = createWebhookHandler(bot, { path: '/telegram-hook', secretToken: 'secret_123' });

  const invoke = async (secret) => {
    const req = {
      method: 'POST',
      url: '/telegram-hook',
      headers: {
        'content-type': 'application/json',
        'x-telegram-bot-api-secret-token': secret
      },
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(JSON.stringify({ update_id: 100, message: { text: 'webhook' } }));
      }
    };
    const res = {
      headersSent: false,
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      end(body) { this.body = body; this.headersSent = true; }
    };
    await handler(req, res);
    return res;
  };

  const denied = await invoke('wrong');
  assert.equal(denied.statusCode, 401);
  const accepted = await invoke('secret_123');
  assert.equal(accepted.statusCode, 200);
  assert.equal(received, 1);
});


test('sendMediaGroup validates Telegram media group size', async () => {
  const bot = new TelegramClient('123:test');
  await assert.rejects(bot.sendMediaGroup(42, [{ type: 'photo', media: 'file-id' }]), TypeError);
});

test('polling rejects invalid configuration before making requests', async () => {
  const bot = new TelegramClient('123:test');
  await assert.rejects(bot.startPolling({ timeout: 99 }), RangeError);
  assert.equal(bot.polling, false);
});


test('sendPhoto accepts a Buffer and builds multipart upload automatically', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ ok: true, result: { message_id: 12 } }), { status: 200 });
  };

  const bot = new TelegramClient('123:test');
  await bot.sendPhoto(42, Buffer.from('fake-image-bytes'));

  assert.ok(request.options.body instanceof FormData);
  assert.equal(request.options.body.get('photo'), 'attach://file0');
  assert.equal(await request.options.body.get('file0').text(), 'fake-image-bytes');
});

test('polling emits connected only when the connection state changes', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    ok: true,
    result: []
  }), { status: 200 });

  const bot = new TelegramClient('123:test', {
    polling: { timeout: 0, retryDelay: 100 }
  });
  const statuses = [];
  bot.on('connection.update', ({ status }) => {
    statuses.push(status);
    if (status === 'connected') void bot.stopPolling();
  });

  await bot.startPolling();
  assert.deepEqual(statuses, ['connecting', 'connected', 'disconnected']);
});

test('bot command helpers map parameters to Bot API methods', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  };
  const bot = new TelegramClient('123:test');
  await bot.setMyCommands([{ command: 'start', description: 'Start' }], { language_code: 'en' });
  await bot.deleteMyCommands({ language_code: 'en' });
  assert.equal(requests[0].url.endsWith('/setMyCommands'), true);
  assert.deepEqual(requests[0].body, { commands: [{ command: 'start', description: 'Start' }], language_code: 'en' });
  assert.equal(requests[1].url.endsWith('/deleteMyCommands'), true);
  assert.deepEqual(requests[1].body, { language_code: 'en' });
});

test('setMyCommands validates command list size and type', async () => {
  const bot = new TelegramClient('123:test');
  await assert.rejects(bot.setMyCommands('not-an-array'), TypeError);
  await assert.rejects(bot.setMyCommands(Array(101).fill({})), TypeError);
});

test('inline query helper maps Telegram parameter names', async () => {
  let body;
  globalThis.fetch = async (url, options) => {
    body = JSON.parse(options.body);
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  };
  const bot = new TelegramClient('123:test');
  await bot.answerInlineQuery('query-1', [], { cache_time: 10 });
  assert.deepEqual(body, { inline_query_id: 'query-1', results: [], cache_time: 10 });
});


test('constructor preserves normalized options and accepts an injected fetch', async () => {
  let called = false;
  const bot = new TelegramClient('123:test', {
    apiRoot: 'https://example.test/',
    timeout: 5000,
    fetch: async () => {
      called = true;
      return new Response(JSON.stringify({ ok: true, result: { id: 1 } }), { status: 200 });
    }
  });
  await bot.getMe();
  assert.equal(bot.options.apiRoot, 'https://example.test');
  assert.equal(bot.options.timeout, 5000);
  assert.equal(called, true);
});

test('constructor rejects invalid timeout, apiRoot and fetch options', () => {
  assert.throws(() => new TelegramClient('123:test', { timeout: 0 }), RangeError);
  assert.throws(() => new TelegramClient('123:test', { apiRoot: 'file:///tmp' }), TypeError);
  assert.throws(() => new TelegramClient('123:test', { fetch: true }), TypeError);
});

test('chat administration helpers map Bot API parameter names', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ method: url.split('/').pop(), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  };
  const bot = new TelegramClient('123:test');
  await bot.banChatMember(-1001, 42, { revoke_messages: true });
  await bot.restrictChatMember(-1001, 42, { can_send_messages: false });
  await bot.createChatInviteLink(-1001, { member_limit: 5 });
  assert.deepEqual(requests, [
    { method: 'banChatMember', body: { chat_id: -1001, user_id: 42, revoke_messages: true } },
    { method: 'restrictChatMember', body: { chat_id: -1001, user_id: 42, permissions: { can_send_messages: false } } },
    { method: 'createChatInviteLink', body: { chat_id: -1001, member_limit: 5 } }
  ]);
});


test('downloadFile uses injected fetch and returns downloaded bytes', async () => {
  const urls = [];
  const bot = new TelegramClient('123:test', {
    fetch: async (url) => {
      urls.push(String(url));
      if (String(url).endsWith('/getFile')) {
        return new Response(JSON.stringify({ ok: true, result: { file_path: 'documents/test.txt' } }), { status: 200 });
      }
      return new Response('downloaded-data', { status: 200 });
    }
  });
  const data = await bot.downloadFile('file-id');
  assert.equal(data.toString(), 'downloaded-data');
  assert.equal(urls.length, 2);
  assert.ok(urls[1].endsWith('/file/bot123:test/documents/test.txt'));
});


test('middleware command handler creates context and replies to the source message', async () => {
  const sent = [];
  const bot = new TelegramClient('123:test', { fetch: async (url, options) => {
    sent.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ ok: true, result: { message_id: 9 } }), { status: 200 });
  }});
  bot.command('echo', ctx => ctx.reply(ctx.match));
  bot.processUpdate({ update_id: 400, message: { message_id: 5, text: '/echo hello', chat: { id: 88 }, from: { id: 1 } } });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(sent[0].text, 'hello');
  assert.equal(sent[0].chat_id, 88);
  assert.equal(sent[0].reply_to_message_id, 5);
});

test('moderation middleware sends welcome and left notices', async () => {
  const { createModerationMiddleware } = await import('../src/index.js');
  const sent = [];
  const bot = new TelegramClient('123:test', { fetch: async (url, options) => {
    sent.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ ok: true, result: { message_id: sent.length } }), { status: 200 });
  }});
  bot.use(createModerationMiddleware({ welcome: true, left: true }));
  bot.processUpdate({ update_id: 401, message: { message_id: 1, chat: { id: -100, title: 'Group' }, new_chat_members: [{ id: 7, first_name: 'Kai' }] } });
  bot.processUpdate({ update_id: 402, message: { message_id: 2, chat: { id: -100, title: 'Group' }, left_chat_member: { id: 8, first_name: 'Lee' } } });
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.match(sent[0].text, /Welcome, Kai/);
  assert.match(sent[1].text, /Goodbye, Lee/);
});

test('middleware failures are emitted as middleware.error', async () => {
  const bot = new TelegramClient('123:test');
  const failure = new Error('middleware failed');
  let received;
  bot.use(() => { throw failure; });
  bot.on('middleware.error', error => { received = error; });
  bot.processUpdate({ update_id: 403, message: { message_id: 1, chat: { id: 1 }, text: 'x' } });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(received, failure);
});


test('anti-link moderation deletes disallowed links and tracks warnings', async () => {
  const calls = [];
  const bot = new TelegramClient('123:test', { fetch: async (url, options) => {
    calls.push({ method: url.split('/').pop(), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  }});
  const moderation = createModerationMiddleware({ antiLink: {
    allowlist: ['trusted.example'], warningLimit: 2, muteDuration: 0
  }});
  bot.use(moderation);
  bot.processUpdate({ update_id: 500, message: {
    message_id: 10, text: 'visit https://bad.example', chat: { id: -100, type: 'supergroup' },
    from: { id: 22, first_name: 'User' },
    entities: [{ type: 'url', offset: 6, length: 18 }]
  }});
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(calls[0].method, 'deleteMessage');
  assert.equal(calls[1].method, 'sendMessage');
  assert.equal(moderation.getWarnings(-100, 22), 1);
});

test('anti-link allowlist permits configured domains and subdomains', async () => {
  const calls = [];
  const bot = new TelegramClient('123:test', { fetch: async (url, options) => {
    calls.push(url.split('/').pop());
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  }});
  bot.use(createModerationMiddleware({ antiLink: { allowlist: ['trusted.example'] } }));
  bot.processUpdate({ update_id: 501, message: {
    message_id: 11, text: 'Docs: https://docs.trusted.example/page',
    chat: { id: -100, type: 'group' }, from: { id: 23 },
    entities: [{ type: 'url', offset: 6, length: 33 }]
  }});
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(calls, []);
});

test('anti-flood removes messages after the configured threshold', async () => {
  const calls = [];
  const bot = new TelegramClient('123:test', { fetch: async (url, options) => {
    calls.push(url.split('/').pop());
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  }});
  bot.use(createModerationMiddleware({ antiFlood: { limit: 2, windowMs: 5000 } }));
  for (let id = 1; id <= 3; id++) {
    bot.processUpdate({ update_id: 510 + id, message: {
      message_id: id, text: 'hello ' + id, chat: { id: -100, type: 'supergroup' },
      from: { id: 24 }
    }});
  }
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(calls, ['deleteMessage']);
});

test('AFK command names are escaped before building the matcher', async () => {
  const sent = [];
  const bot = new TelegramClient('123:test', { fetch: async (url, options) => {
    sent.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  }});
  bot.use(createModerationMiddleware({ afk: { command: 'a.fk' } }));
  bot.processUpdate({ update_id: 520, message: {
    message_id: 1, text: '/a.fk away', chat: { id: -100, type: 'group' },
    from: { id: 25, first_name: 'User' }
  }});
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.match(sent[0], /away/);
});
