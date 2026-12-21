import { jwtDecode } from "jwt-decode";

export type User = { id: string; email: string };

/** Display-only: the API verifies the token itself. */
export const userFromIdToken = (idToken: string): User => {
  const { sub, email } = jwtDecode<{ sub: string; email?: string }>(idToken);
  return { id: sub, email: email ?? "" };
};
