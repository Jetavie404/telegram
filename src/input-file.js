import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

const MIME_TYPES = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.pdf': 'application/pdf', '.txt': 'text/plain',
  '.json': 'application/json', '.zip': 'application/zip'
};

export class InputFile {
  constructor(data, options = {}) {
    if (!(data instanceof Blob) && !Buffer.isBuffer(data) && !(data instanceof Uint8Array)) {
      throw new TypeError('InputFile data must be a Blob, Buffer, or Uint8Array.');
    }
    this.data = data;
    this.filename = options.filename ?? 'upload.bin';
    this.contentType = options.contentType ?? (data instanceof Blob ? data.type : 'application/octet-stream');
  }

  static fromBuffer(buffer, filename = 'upload.bin', contentType) {
    return new InputFile(buffer, { filename, contentType });
  }

  static async fromPath(path, options = {}) {
    const data = await readFile(path);
    return new InputFile(data, {
      filename: options.filename ?? basename(path),
      contentType: options.contentType ?? MIME_TYPES[extname(options.filename ?? path).toLowerCase()] ?? 'application/octet-stream'
    });
  }

  static fromBlob(blob, filename = 'upload.bin') {
    return new InputFile(blob, { filename, contentType: blob.type });
  }
}

export async function buildRequestBody(payload) {
  const files = [];
  let index = 0;

  const replaceFiles = value => {
    if (
      value instanceof InputFile ||
      value instanceof Blob ||
      Buffer.isBuffer(value) ||
      value instanceof Uint8Array
    ) {
      const file = value instanceof InputFile
        ? value
        : new InputFile(value, {
            filename: value instanceof Blob ? 'upload.bin' : 'upload.bin'
          });
      const name = `file${index++}`;
      files.push({ name, file });
      return `attach://${name}`;
    }
    if (Array.isArray(value)) return value.map(replaceFiles);
    if (value && typeof value === 'object' && !(value instanceof Blob)) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceFiles(item)]));
    }
    return value;
  };

  const normalized = replaceFiles(payload);
  if (!files.length) return JSON.stringify(normalized);

  const form = new FormData();
  for (const [key, value] of Object.entries(normalized)) {
    if (value === undefined || value === null) continue;
    form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  }
  for (const { name, file } of files) {
    const blob = file.data instanceof Blob
      ? file.data
      : new Blob([file.data], { type: file.contentType });
    form.append(name, blob, file.filename);
  }
  return form;
}
