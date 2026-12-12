import { timingSafeEqual } from 'node:crypto';

function send(res, status, message) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('content-type', 'text/plain; charset=utf-8');
  res.end(message);
}

function safeEqual(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readBody(req, maxBytes) {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > maxBytes) {
    const error = new Error('Webhook payload is too large.');
    error.statusCode = 413;
    throw error;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error('Webhook payload is too large.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Create a handler compatible with Node.js http.Server and most frameworks
 * that expose Node's IncomingMessage and ServerResponse objects.
 */
export function createWebhookHandler(client, options = {}) {
  if (!client || typeof client.processUpdate !== 'function') {
    throw new TypeError('A TelegramClient instance is required.');
  }

  const config = {
    path: '/',
    secretToken: undefined,
    maxBodyBytes: 1_048_576,
    ...options
  };

  if (!Number.isInteger(config.maxBodyBytes) || config.maxBodyBytes < 1) {
    throw new TypeError('maxBodyBytes must be a positive integer.');
  }

  return async function telegramWebhookHandler(req, res) {
    if (req.method !== 'POST') return send(res, 405, 'Method Not Allowed');

    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (pathname !== config.path) return send(res, 404, 'Not Found');

    if (config.secretToken) {
      const supplied = req.headers['x-telegram-bot-api-secret-token'];
      if (!safeEqual(supplied, config.secretToken)) {
        return send(res, 401, 'Unauthorized');
      }
    }

    const contentType = String(req.headers['content-type'] ?? '');
    if (!contentType.toLowerCase().includes('application/json')) {
      return send(res, 415, 'Unsupported Media Type');
    }

    try {
      const raw = await readBody(req, config.maxBodyBytes);
      let update;
      try {
        update = JSON.parse(raw);
      } catch {
        return send(res, 400, 'Invalid JSON');
      }

      client.processUpdate(update);
      return send(res, 200, 'OK');
    } catch (error) {
      client.emit('webhook.error', error);
      return send(res, error.statusCode ?? 500, error.statusCode === 413 ? 'Payload Too Large' : 'Webhook Error');
    }
  };
}
