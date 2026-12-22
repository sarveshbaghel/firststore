import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const fieldErrors = err.errors.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(422).json({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      fieldErrors,
    });
    return;
  }

  // Mongoose invalid ObjectId (CastError)
  if (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name: string }).name === 'CastError'
  ) {
    res.status(400).json({
      code: 'INVALID_ID',
      message: 'Invalid resource ID format',
    });
    return;
  }

  // Mongo duplicate key error
  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: number }).code === 11000) {
    const keyPattern = (err as { keyPattern?: Record<string, unknown> }).keyPattern;
    const field = keyPattern ? Object.keys(keyPattern)[0] : 'field';
    res.status(409).json({
      code: 'DUPLICATE_RESOURCE',
      message: `This ${field} is already in use`,
      fieldErrors: [{ field, message: `This ${field} is already in use` }],
    });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Something went wrong on our side. Please try again',
  });
}
