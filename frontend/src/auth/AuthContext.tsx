import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useApiClient } from "../api/ApiClientContext";
import redirectToLogin from "./redirectToLogin";
import { type User, userFromIdToken } from "./User";

/** auth-service ID tokens last an hour; refresh well before that. */
const REFRESH_INTERVAL_MS = 29 * 60 * 1000;

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: User };

const AuthContext = createContext<AuthState>({ status: "loading" });

export const useAuth = () => useContext(AuthContext);

type Props = {
  children: ReactNode;
  /** For tests. */
  onUnauthenticated?: () => void;
};

export const AuthProvider = ({
  children,
  onUnauthenticated = redirectToLogin,
}: Props) => {
  const apiClient = useApiClient();
  const [state, setState] = useState<AuthState>({ status: "loading" });

  const refresh = useCallback(async () => {
    const idToken = await apiClient.refreshAuthToken();
    if (idToken) {
      setState({ status: "authenticated", user: userFromIdToken(idToken) });
    } else {
      onUnauthenticated();
    }
  }, [apiClient, onUnauthenticated]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
};
