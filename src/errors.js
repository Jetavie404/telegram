export class TelegramError extends Error {
  constructor(message, { code, description, parameters, method } = {}) {
    super(message);
    this.name = 'TelegramError';
    this.code = code ?? null;
    this.description = description ?? message;
    this.parameters = parameters ?? null;
    this.method = method ?? null;
  }
}

export class TelegramNetworkError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = 'TelegramNetworkError';
  }
}
