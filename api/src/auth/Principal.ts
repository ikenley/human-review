import type { PrincipalKind } from "../config/AccessConfig.ts";

/** The authenticated caller: a machine (e.g. an IAM role via STS
 *  GetWebIdentityToken) or a human (via the auth-service / Cognito). */
export type Principal = {
  kind: PrincipalKind;
  /** The token's `sub`. For machines this is what the allowlist matches. */
  id: string;
  /** Lower-cased `email` claim. Present for humans. */
  email: string | null;
  /** The TrustedIssuer.name that issued the token, for logs. */
  issuerName: string;
};
