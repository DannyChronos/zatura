/**
 * Error handler shared by the "fixed" example servers.
 *
 * Express prints every error that reaches its default handler, including plain
 * client mistakes such as a payload over the body-parser limit (413). A
 * correct server answers those with their own 4xx status and says nothing,
 * so only genuine faults end up in the logs.
 */
import type { ErrorRequestHandler } from 'express';

export const clientErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  const status = (error as { status?: unknown }).status;

  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({ error: 'request rejected' });
    return;
  }

  next(error);
};
