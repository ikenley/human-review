import { type AwilixContainer, asValue } from "awilix";
import type { NextFunction, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import type { ApiCradle } from "../container/Cradle.ts";

/**
 * Creates the request-level container scope, holding the request id used for
 * log tracing and, after authentication, the Principal.
 */
export const requestScopeMiddleware =
  (container: AwilixContainer<ApiCradle>) =>
  (_req: Request, res: Response, next: NextFunction) => {
    const scope = container.createScope();
    scope.register({ requestId: asValue(uuidv4()) });
    res.locals.scope = scope;
    next();
  };

export default requestScopeMiddleware;
