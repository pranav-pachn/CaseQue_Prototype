export type SttErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_AUDIO"
  | "UNSUPPORTED_FORMAT"
  | "AUDIO_TOO_LONG"
  | "AUTH_ERROR"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "BATCH_FAILED"
  | "BATCH_TIMEOUT"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "PROVIDER_ERROR";

export class SttProviderError extends Error {
  code: SttErrorCode;
  statusCode: number;
  retryable: boolean;

  constructor(
    code: SttErrorCode,
    statusCode: number,
    message: string,
    retryable = false
  ) {
    super(message);
    this.name = "SttProviderError";
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}
