export interface FieldError {
  field: string;
  message: string;
}

/**
 * Standard API error matching PRD Section 15.6: { code, message, fieldErrors }.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fieldErrors?: FieldError[];

  constructor(statusCode: number, code: string, message: string, fieldErrors?: FieldError[]) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  badRequest: (message: string, fieldErrors?: FieldError[]) =>
    new AppError(400, 'BAD_REQUEST', message, fieldErrors),
  unauthorized: (message = 'Authentication required') =>
    new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'You do not have permission to perform this action') =>
    new AppError(403, 'FORBIDDEN', message),
  notFound: (resource = 'Resource') =>
    new AppError(404, 'NOT_FOUND', `${resource} not found`),
  conflict: (message: string) =>
    new AppError(409, 'CONFLICT', message),
  locked: (message: string) =>
    new AppError(423, 'ACCOUNT_LOCKED', message),
  validation: (fieldErrors: FieldError[], message = 'Validation failed') =>
    new AppError(422, 'VALIDATION_ERROR', message, fieldErrors),
};
