import config from "../config";

const authUrl = (action: "login" | "logout") =>
  `${config.authApiPrefix}/${action}?r=${encodeURIComponent(window.location.href)}`;

/** Send the user through auth-service's login, then back to this page. */
export const redirectToLogin = () => {
  window.location.assign(authUrl("login"));
};

export const logoutUrl = () => authUrl("logout");

export default redirectToLogin;
