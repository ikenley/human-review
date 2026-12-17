import type { NextFunction, Request, Response } from "express";
import type { AccessConfig } from "../config/AccessConfig.ts";
import type { ApiCradle } from "../container/Cradle.ts";
import { getRequestScope } from "../container/getRequestScope.ts";
import { forbidden } from "../middleware/HttpException.ts";
import type { Principal } from "./Principal.ts";

/**
 * Coarse authorization for v1: global allowlists from AccessConfig.
 * Must run after AuthenticationMiddlewareProvider.
 */
export default class AuthorizationMiddleware {
  protected accessConfig: AccessConfig;

  constructor({ accessConfig }: ApiCradle) {
    this.accessConfig = accessConfig;
  }

  public isAllowedMachine(principal: Principal) {
    return (
      principal.kind === "machine" &&
      this.accessConfig.allowed_machine_principals.includes(principal.id)
    );
  }

  public isAllowedHuman(principal: Principal) {
    return (
      principal.kind === "human" &&
      principal.email !== null &&
      this.accessConfig.allowed_human_emails.includes(principal.email)
    );
  }

  /** Only allowlisted machine principals (create, cancel). */
  public requireMachine = this.guard((p) => this.isAllowedMachine(p));

  /** Only allowlisted humans (confirm). */
  public requireHuman = this.guard((p) => this.isAllowedHuman(p));

  /** Any allowlisted principal (read). */
  public requireAny = this.guard(
    (p) => this.isAllowedMachine(p) || this.isAllowedHuman(p),
  );

  private guard(isAllowed: (principal: Principal) => boolean) {
    return (_req: Request, res: Response, next: NextFunction) => {
      const scope = getRequestScope(res);
      const { principal } = scope.cradle;
      if (!isAllowed(principal)) {
        scope.cradle.loggerProvider
          .provide("AuthorizationMiddleware")
          .info("Principal not allowed", {
            kind: principal.kind,
            id: principal.id,
            issuer: principal.issuerName,
          });
        throw forbidden();
      }
      next();
    };
  }
}
