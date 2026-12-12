import { makeTelegramBot } from '../src/index.js';
import config from './config.js';

if (!config.token || config.token === 'PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE') {
  throw new Error('Set your Telegram bot token in examples/config.js first.');
}

const bot = makeTelegramBot(config.token, {
  timeout: 30_000,
  polling: {
    timeout: 25,
    retryDelay: 1_500
  }
});

const startedAt = Date.now();

bot.on('message', async (message) => {
  const chatId = message.chat.id;
  const text = message.text ?? '';

  try {
    if (text === '/start') {
      await bot.sendMessage(chatId, [
        '<b>Jetavie Telegram Test Bot</b>',
        '',
        'Library berhasil menerima pesan.',
        '',
        'Kirim /help untuk melihat perintah.'
      ].join('\n'), { parse_mode: 'HTML' });
      return;
    }

    if (text === '/help') {
      await bot.sendMessage(chatId, [
        '<b>Daftar perintah</b>',
        '/start - Mulai bot',
        '/ping - Tes respons API',
        '/id - Lihat ID chat dan user',
        '/info - Tes getMe dan info bot',
        '/button - Tes inline keyboard dan callback',
        '/echo teks - Mengulang pesan'
      ].join('\n'), { parse_mode: 'HTML' });
      return;
    }

    if (text === '/ping') {
      const before = Date.now();
      await bot.sendMessage(chatId, `🏓 Pong!\nAPI response: ${Date.now() - before} ms`);
      return;
    }

    if (text === '/id') {
      await bot.sendMessage(chatId, [
        `Chat ID: <code>${chatId}</code>`,
        `User ID: <code>${message.from?.id ?? '-'}</code>`,
        `Message ID: <code>${message.message_id}</code>`
      ].join('\n'), { parse_mode: 'HTML' });
      return;
    }

    if (text === '/info') {
      const me = await bot.getMe();
      await bot.sendMessage(chatId, [
        '<b>Bot information</b>',
        `Name: ${me.first_name}`,
        `Username: @${me.username ?? '-'}`,
        `Bot ID: <code>${me.id}</code>`,
        `Library: @jetavie/telegram`
      ].join('\n'), { parse_mode: 'HTML' });
      return;
    }

    if (text === '/button') {
      await bot.sendMessage(chatId, 'Inline keyboard test berhasil dikirim. Tekan tombol di bawah:', {
        reply_markup: {
          inline_keyboard: [[
            { text: 'Test callback', callback_data: 'test_callback' }
          ]]
        }
      });
      return;
    }

    if (text.startsWith('/echo ')) {
      await bot.sendMessage(chatId, text.slice(6) || '(kosong)');
    }
  } catch (error) {
    console.error('Message handler error:', error);
    await bot.sendMessage(chatId, 'Terjadi error saat memproses perintah.');
  }
});

bot.on('callback_query', async (query) => {
  try {
    await bot.answerCallbackQuery(query.id, { text: 'Callback diterima!' });
    if (query.message) {
      await bot.sendMessage(query.message.chat.id, `✅ Callback berhasil! Data: ${query.data}`);
    }
  } catch (error) {
    console.error('Callback handler error:', error);
  }
});

bot.on('connection.update', ({ status, error }) => {
  console.log(`[Connection] ${status}`);
  if (error) console.error(error);
});

bot.on('polling.error', (error) => {
  console.error('[Polling error]', error);
});

bot.on('error', (error) => {
  console.error('[Telegram error]', error);
});

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Stopping bot...`);
  await bot.stopPolling();
  console.log(`Bot stopped. Uptime: ${Math.floor((Date.now() - startedAt) / 1000)}s`);
  process.exit(0);
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

try {
  const me = await bot.getMe();
  console.log(`Logged in as @${me.username}`);
  console.log('Send /start to your bot on Telegram.');
  await bot.startPolling();
} catch (error) {
  console.error('Failed to start bot:', error);
  await bot.stopPolling();
  process.exitCode = 1;
}
