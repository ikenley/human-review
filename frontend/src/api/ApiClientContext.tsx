import { createContext, type ReactNode, useContext, useMemo } from "react";
import redirectToLogin from "../auth/redirectToLogin";
import { type ApiClient, createApiClient } from "./ApiClient";

const ApiClientContext = createContext<ApiClient | null>(null);

export const useApiClient = () => {
  const client = useContext(ApiClientContext);
  if (!client) {
    throw new Error("useApiClient must be used inside ApiClientProvider");
  }
  return client;
};

type Props = {
  children: ReactNode;
  /** For tests. */
  client?: ApiClient;
};

export const ApiClientProvider = ({ children, client }: Props) => {
  const value = useMemo(
    () => client ?? createApiClient({ onUnauthenticated: redirectToLogin }),
    [client],
  );
  return (
    <ApiClientContext.Provider value={value}>
      {children}
    </ApiClientContext.Provider>
  );
};
