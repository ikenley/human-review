import type { ReactNode } from "react";
import Loadmask from "../shared/Loadmask";
import { useAuth } from "./AuthContext";

/** Renders children once logged in. Until then AuthProvider is either
 *  fetching a token or redirecting to the login page. */
const PrivateRoute = ({ children }: { children: ReactNode }) => {
  const auth = useAuth();
  return auth.status === "authenticated" ? children : <Loadmask />;
};

export default PrivateRoute;
