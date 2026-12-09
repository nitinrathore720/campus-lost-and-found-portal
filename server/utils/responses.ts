import type { Response } from 'express';

export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message: string = 'Success',
  status: number = 200
): Response {
  return res.status(status).json({
    success: true,
    data,
    message,
  });
}

export function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown
): Response {
  const body: Record<string, unknown> = {
    success: false,
    data: null,
    message,
    code,
  };
  if (details !== undefined) {
    body.details = details;
  }
  return res.status(status).json(body);
}
