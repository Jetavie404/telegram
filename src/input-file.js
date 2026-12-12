import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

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
      contentType: options.contentType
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
    if (value instanceof InputFile) {
      const name = `file${index++}`;
      files.push({ name, file: value });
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
