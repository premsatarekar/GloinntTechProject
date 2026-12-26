// Keeps the login token, and tells the app when the session has ended.
const TOKEN_KEY = 'workforce_token';
let onExpired = () => {};

export const session = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
  setExpiredHandler: (handler) => { onExpired = handler; },
  expire: () => onExpired(),
};
