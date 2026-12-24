import { ErrorCode } from "@voidex/shared";

const STATUS: Partial<Record<ErrorCode, number>> = {
  [ErrorCode.ValidationFailed]: 400,
  [ErrorCode.NotFound]: 404,
  [ErrorCode.Unauthenticated]: 401,
  [ErrorCode.RecipientNotFound]: 422,
  [ErrorCode.RecipientExternal]: 422,
  [ErrorCode.NoRecipients]: 422,
  [ErrorCode.DraftAlreadySent]: 409,
  [ErrorCode.AttachmentTooLarge]: 413,
  [ErrorCode.AttachmentTypeNotAllowed]: 415,
  [ErrorCode.AttachmentLimit]: 422,
};

/** An error that is safe to show to the client. Anything else becomes a 500. */
export class AppError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly options: { status?: number; fields?: Record<string, string>; details?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.status = options.status ?? STATUS[code] ?? 400;
  }
}

export const fail = (code: ErrorCode, message: string, options?: AppError["options"]) =>
  new AppError(code, message, options);

export const validationError = (fields: Record<string, string>, message = "Some fields are invalid.") =>
  new AppError(ErrorCode.ValidationFailed, message, { fields });

export const notFound = (what = "Resource") => new AppError(ErrorCode.NotFound, `${what} not found.`);

