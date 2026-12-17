import type { NextFunction, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import LoggerInstance from "../loaders/logger.ts";
import HttpException from "./HttpException.ts";

/**
 * Final error handler.
 * - Errors below 500 (HttpException, body-parser's 400/413) return their message.
 * - A 5xx HttpException was thrown on purpose, so its message is safe to
 *   return; it's still logged with an error id.
 * - Anything else is logged and returned as an opaque error id (with the real
 *   message only in development).
 */
export const exceptionMiddleware = (
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const status: number = err.status || err.statusCode || 500;

  if (status < 500) {
    res.status(status).json({ message: err.message, ...(err.details ?? {}) });
    return;
  }

  const errorId = uuidv4();
  LoggerInstance.error(`An error occurred. Error code: ${errorId}`, {
    errorMessage: err.message,
    stack: err.stack,
    module: "exceptionMiddleware",
  });

  const isIntentional = err instanceof HttpException;
  const isDevelopment = process.env.NODE_ENV === "development";
  const message =
    isIntentional || isDevelopment
      ? err.message
      : `An error occurred. Error code: ${errorId}`;

  res.status(status).json({ message, errorId, ...(err.details ?? {}) });
};

export default exceptionMiddleware;
