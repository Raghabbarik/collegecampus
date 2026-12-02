import { Response } from 'express';

interface PostgrestErrorLike {
  code?: string;
  message: string;
  details?: string | null;
}

export function sendSupabaseError(
  res: Response,
  error: PostgrestErrorLike,
  context: string,
): void {
  if (error.code === '23505') {
    res.status(409).json({
      error: 'Conflict',
      message: `${context}: A record with the same unique name or code already exists.`,
    });
    return;
  }

  if (error.code === '23503') {
    res.status(409).json({
      error: 'Reference Conflict',
      message: `${context}: This record is currently referenced by subjects or documents and cannot be deleted.`,
    });
    return;
  }

  if (error.code === '22P02') {
    res.status(400).json({
      error: 'Bad Request',
      message: `${context}: Invalid identifier format.`,
    });
    return;
  }

  res.status(500).json({
    error: 'Database Error',
    message: error.message || `${context} failed.`,
  });
}
