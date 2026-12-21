export const AUTH_SESSION_EXPIRED_EVENT = 'idolmate:auth-session-expired';

const sessionErrorMessages = new Set([
  'Authentication required',
  'Invalid or expired token',
  'Session expired. Please sign in again.'
]);

export function isAuthenticationSessionError(error) {
  return error?.response?.status === 401
    && sessionErrorMessages.has(error.response.data?.error);
}
