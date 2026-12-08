import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

/** Turns thrown errors into JSON the app can show. */
export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof ZodError) {
    return res.status(400).json({ error: error.issues[0]?.message ?? 'Invalid request.' });
  }
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  // Malformed JSON and similar errors from Express carry their own status.
  const status = (error as { status?: number }).status;
  if (status === 413) return res.status(413).json({ error: 'That is too large to send.' });
  if (status && status < 500) return res.status(status).json({ error: 'Invalid request.' });

  console.error(error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

/** Any path no route answered: JSON like every other answer, not Express's HTML page. */
export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: 'Not found.' });
}

/** An error whose message is safe to show to the user. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
