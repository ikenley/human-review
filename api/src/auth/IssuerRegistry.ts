import { createRemoteJWKSet, type JWTVerifyGetKey } from "jose";
import type { TrustedIssuer } from "../config/AccessConfig.ts";

export type KeyResolverFactory = (issuer: TrustedIssuer) => JWTVerifyGetKey;

const remoteJwks: KeyResolverFactory = (issuer) =>
  createRemoteJWKSet(
    new URL(issuer.jwks_uri ?? `${issuer.issuer}/.well-known/jwks.json`),
  );

/**
 * The trusted issuers and their signing keys.
 *
 * App-lifetime: each remote JWKS is fetched lazily and cached by jose, so it
 * must outlive a single request. Tests pass a factory that returns a local
 * JWKS, which exercises the real verification path without a network call.
 */
export default class IssuerRegistry {
  private entries: Map<
    string,
    { issuer: TrustedIssuer; getKey: JWTVerifyGetKey }
  >;

  constructor(issuers: TrustedIssuer[], keyResolver = remoteJwks) {
    this.entries = new Map(
      issuers.map((issuer) => [
        issuer.issuer,
        { issuer, getKey: keyResolver(issuer) },
      ]),
    );
  }

  /** Look up by the token's (unverified) `iss` claim. */
  public get(iss: string) {
    return this.entries.get(iss) ?? null;
  }
}
