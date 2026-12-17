import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  SignJWT,
} from "jose";
import type { TrustedIssuer } from "../../src/config/AccessConfig.ts";

export const MACHINE_ISSUER: TrustedIssuer = {
  name: "test-sts",
  kind: "machine",
  issuer: "https://sts.test.example",
  audience: "human-review",
};

export const HUMAN_ISSUER: TrustedIssuer = {
  name: "test-auth-service",
  kind: "human",
  issuer: "https://cognito.test.example/us-east-1_test",
  audience: "test-client-id",
  token_use: "id",
};

export const TRUSTED_ISSUERS = [MACHINE_ISSUER, HUMAN_ISSUER];

const KID = "test-key";

/**
 * Real signing keys, held in memory. Tests verify tokens through the same
 * jose code path as production; only the key source differs (a local JWKS
 * instead of a fetched one).
 */
const signing = await generateKeyPair("RS256");
const attacker = await generateKeyPair("RS256");
const publicJwk = {
  ...(await exportJWK(signing.publicKey)),
  kid: KID,
  alg: "RS256",
};

export const localJwks = createLocalJWKSet({ keys: [publicJwk] });

type SignOptions = {
  claims?: JWTPayload & Record<string, unknown>;
  expiresIn?: string | number;
  /** Sign with a key that isn't in the trusted JWKS. */
  untrustedKey?: boolean;
};

const sign = async (
  issuer: TrustedIssuer,
  { claims = {}, expiresIn = "5m", untrustedKey = false }: SignOptions,
) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: KID })
    .setIssuer(issuer.issuer)
    .setAudience(issuer.audience)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(untrustedKey ? attacker.privateKey : signing.privateKey);

export const machineToken = (sub: string, options: SignOptions = {}) =>
  sign(MACHINE_ISSUER, {
    ...options,
    claims: { sub, ...options.claims },
  });

export const humanToken = (
  email: string,
  options: SignOptions & { sub?: string } = {},
) =>
  sign(HUMAN_ISSUER, {
    ...options,
    claims: {
      sub: options.sub ?? `user-${email}`,
      email,
      token_use: "id",
      ...options.claims,
    },
  });

export const bearer = (token: string) => `Bearer ${token}`;
