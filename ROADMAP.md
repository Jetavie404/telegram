# @jetavie/telegram Roadmap

Roadmap resmi pengembangan @jetavie/telegram. Checklist ini memisahkan fitur yang sudah tersedia dari pekerjaan lanjutan supaya implementasi berikutnya tidak mengulang pekerjaan yang sudah selesai.

> Status saat ini: **v0.4.0** — development release, belum dinyatakan stabil untuk 1.0.0.

## Sudah tersedia

- [x] ESM-first package untuk Node.js 20+.
- [x] Telegram Bot API client dengan custom fetch injection.
- [x] EventEmitter dan dispatch update ke event berdasarkan tipe.
- [x] Long polling dengan reconnect/backoff, penanganan rate limit, dan graceful stop.
- [x] Middleware, command handler, text handler, dan context API.
- [x] Helper pesan, media, chat, poll, lokasi, kontak, forwarding, copying, callback query, dan administrasi grup.
- [x] Upload multipart dari path lokal, Buffer, dan Blob.
- [x] Media group dengan dukungan attach://.
- [x] Download file Telegram dan pembuatan file link.
- [x] Webhook handler dengan validasi method, path, content type, secret token, dan batas ukuran body.
- [x] Moderasi grup opsional: welcome/left, AFK, anti-link, anti-flood, warning, dan auto-mute.
- [x] TypeScript declarations awal.
- [x] Unit tests dan GitHub Actions untuk Node.js 20, 22, dan 24.

## Phase 1 — Reliability & Core

- [ ] Audit lifecycle polling: start/stop berulang, reconnect, abort, timeout, dan shutdown.
- [ ] Pastikan update offset tidak hilang atau diproses berulang pada kondisi reconnect; dokumentasikan batas jaminannya.
- [ ] Tambahkan opsi penyimpanan offset/update state bila dibutuhkan.
- [ ] Perkuat penanganan Telegram API errors, retry_after, network errors, dan error payload yang tidak standar.
- [ ] Tambahkan proteksi agar polling dan webhook tidak berjalan bersamaan dari instance yang sama.
- [ ] Perbaiki validasi opsi client dan pesan error agar konsisten.
- [ ] Audit memory leak pada listener, timer, abort controller, dan middleware.

## Phase 2 — Media & Rich Messages

- [ ] Dukungan upload Node.js Readable/Web Streams dengan lifecycle dan error handling yang aman.
- [ ] Tambahkan pengujian media group untuk kombinasi file lokal, Buffer, URL, dan attach://.
- [ ] Audit MIME type, filename, ukuran file, dan multipart boundary.
- [ ] Tambahkan helper untuk media dan metode Bot API baru yang relevan.
- [ ] Perluas dukungan rich message Telegram: HTML entities, blockquote, expandable blockquote, spoiler, custom emoji, caption formatting, dan entity offsets.
- [ ] Helper keyboard yang lebih ergonomis: inline keyboard, reply keyboard, remove keyboard, force reply, dan callback data.
- [ ] Dukungan style tombol Bot API jika tersedia pada versi API yang ditargetkan, tanpa menjanjikan warna yang tidak didukung klien Telegram.
- [ ] Tambahkan helper edit/copy/forward dan media caption yang konsisten.

## Phase 3 — Bot API Coverage

- [ ] Audit daftar resmi Telegram Bot API dan buat matriks endpoint: tersedia, belum tersedia, atau sengaja tidak dibungkus.
- [ ] Tambahkan helper untuk endpoint yang sering dipakai: forum topics, reactions, payments, games, stickers, chat permissions, dan menu.
- [ ] Pastikan semua method dapat diakses lewat bot.call() meskipun belum punya helper khusus.
- [ ] Konsistensikan nama method, parameter, return value, dan TypeScript types.
- [ ] Tambahkan dukungan update types baru tanpa mematahkan event raw updates.

## Phase 4 — Middleware & Bot Framework

- [ ] Middleware composer yang mendukung urutan, error propagation, dan pencegahan next() dipanggil lebih dari sekali.
- [ ] Command matching lebih lengkap: alias, command mention, scope, dan parsing argument.
- [ ] Context helper untuk callback query, inline query, edited message, channel post, dan update non-message.
- [ ] Session/state middleware dengan storage adapter yang bisa diganti.
- [ ] Moderation storage adapter agar AFK dan warning dapat bertahan setelah restart.
- [ ] Konfigurasi per-chat/per-user dan pengecualian admin yang lebih fleksibel.
- [ ] Rate limiting middleware yang dapat dikonfigurasi dan diuji.

## Phase 5 — Webhook & Runtime Integrations

- [ ] Adapter resmi untuk Node HTTP, Express, Fastify, dan serverless handler bila kompatibel.
- [ ] Opsi webhook secret, path, body size, dan response behavior yang terdokumentasi.
- [ ] Pengujian webhook untuk request invalid, duplicate update, dan error middleware.
- [ ] Panduan deployment polling vs webhook untuk VPS, Docker, dan platform hosting.
- [ ] Graceful shutdown helper untuk aplikasi Node.js.

## Phase 6 — Testing, Types & Documentation

- [ ] Tingkatkan unit test untuk semua helper dan edge cases.
- [ ] Mock Telegram API yang konsisten dan integration test opsional menggunakan token milik penguji.
- [ ] Jangan menaruh token bot asli dalam CI, log, fixture, atau repository.
- [ ] Lengkapi TypeScript declarations untuk seluruh export, event, context, middleware, dan options.
- [ ] Tambahkan contoh JavaScript dan TypeScript yang bisa dijalankan.
- [ ] Dokumentasikan setiap helper, parameter, return value, error, dan batasan Telegram API.
- [ ] Tambahkan test coverage report dan pemeriksaan package contents sebelum release.
- [ ] Uji instalasi package dari npm pada project bersih.

## Phase 7 — Release & Compatibility

- [ ] Tetapkan kebijakan semantic versioning dan changelog.
- [ ] Tambahkan release workflow dan npm publish workflow.
- [ ] Audit ESM exports dan pertimbangkan CommonJS hanya jika benar-benar dibutuhkan.
- [ ] Verifikasi kompatibilitas pada Node.js LTS yang didukung.
- [ ] Benchmark polling, dispatch, upload, dan middleware.
- [ ] Tetapkan kriteria stabilitas dan breaking-change policy untuk v1.0.0.

## Kriteria sebelum v1.0.0

- [ ] Semua fitur publik memiliki tests dan dokumentasi.
- [ ] CI seluruh versi Node.js yang didukung lulus.
- [ ] Tidak ada bug kritis yang diketahui pada polling, webhook, upload, dan shutdown.
- [ ] TypeScript declarations sesuai implementasi.
- [ ] Instalasi dan contoh penggunaan berhasil pada project baru.
- [ ] API publik dan kebijakan breaking changes sudah ditetapkan.

## Catatan desain

- Library tetap ESM-first dan menggunakan API bawaan Node.js jika memungkinkan.
- Jangan menambahkan dependency runtime tanpa alasan yang jelas.
- Bot API resmi menjadi acuan utama; jangan mengklaim fitur UI seperti warna tombol jika Telegram client/API tidak mendukungnya.
- Fitur baru harus menyertakan tests, types, dokumentasi, dan contoh penggunaan.
- Fitur yang sudah ditandai selesai di atas tidak perlu dibuat ulang; fokus pada audit, perbaikan, dan perluasan.
