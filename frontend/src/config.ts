export const config = {
  /** e.g. https://review.example.com/api, or /api locally (Vite proxy) */
  apiPrefix: import.meta.env.VITE_API_URL_PREFIX ?? "/api",
  /** auth-service, e.g. https://auth.example.com/auth/api */
  authApiPrefix: import.meta.env.VITE_AUTH_API_URL_PREFIX ?? "/auth/api",
  version: import.meta.env.VITE_VERSION ?? "LOCAL",
};

export default config;
