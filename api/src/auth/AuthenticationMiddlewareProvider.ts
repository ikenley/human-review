import { asValue } from "awilix";
import type { NextFunction, Request, Response } from "express";
import { getRequestScope } from "../container/getRequestScope.ts";

/**
 * Provides the "isAuthenticated" middleware.
 *
 * App-lifetime and stateless: it registers its handler once at boot, so
 * request-scoped dependencies are resolved per request from res.locals.scope.
 */
export default class AuthenticationMiddlewareProvider {
  public provide() {
    return async (req: Request, res: Response, next: NextFunction) => {
      const scope = getRequestScope(res);
      const principal = await scope.cradle.jwtValidationService.validate(
        req.headers.authorization,
      );

      // Inject the Principal into the request scope, for everything downstream
      scope.register({ principal: asValue(principal) });
      next();
    };
  }
}
