// Login with Google through Cognito (app shell AC 6, AC 7). Config comes from .env.<env>,
// written by `make infra-deploy`; without it the app runs logged out (public modules only).
import { setAccessTokenGetter } from '@app/module-sdk';
import { CircularProgress } from '@mui/material';
import { WebStorageStateStore } from 'oidc-client-ts';
import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { AuthProvider, useAuth } from 'react-oidc-context';
import { Navigate } from 'react-router-dom';

export interface Session {
  enabled: boolean;
  loading: boolean;
  user?: { name: string; email?: string };
  login(): void;
  logout(): void;
}

export const SessionContext = createContext<Session>({
  enabled: false,
  loading: false,
  login() {},
  logout() {},
});
export const useSession = () => useContext(SessionContext);

const { COGNITO_ISSUER, COGNITO_CLIENT_ID, COGNITO_DOMAIN, APP_ID, APP_ENV } = import.meta.env;
// Browser storage keys derive from APP_ID and APP_ENV (AC 15), so two deployments on one
// machine never share a session.
const STORAGE_PREFIX = `${APP_ID ?? 'example-strategy-app'}-${APP_ENV ?? 'dev'}.`;
const RETURN_TO = `${STORAGE_PREFIX}auth.returnTo`;

const oidc =
  COGNITO_ISSUER && COGNITO_CLIENT_ID
    ? {
        authority: COGNITO_ISSUER,
        client_id: COGNITO_CLIENT_ID,
        redirect_uri: `${location.origin}/auth/callback`,
        scope: 'openid email profile',
        extraQueryParams: { identity_provider: 'Google' }, // straight to Google
        // Session in localStorage survives browser restarts; login state is per-tab.
        userStore: new WebStorageStateStore({ store: localStorage, prefix: `${STORAGE_PREFIX}oidc.` }),
        stateStore: new WebStorageStateStore({ store: sessionStorage, prefix: `${STORAGE_PREFIX}oidc.` }),
        automaticSilentRenew: true, // refresh token keeps the session (30 days)
        onSigninCallback: () => history.replaceState(null, '', '/auth/callback'),
      }
    : undefined;

function OidcSession({ children }: { children: ReactNode }) {
  const auth = useAuth();
  // Layout effect: set before any module's data fetch (those run in passive effects).
  useLayoutEffect(() => setAccessTokenGetter(() => auth.user?.access_token), [auth.user]);
  const session = useMemo<Session>(() => {
    const profile = auth.user?.profile;
    return {
      enabled: true,
      loading: auth.isLoading,
      user:
        auth.isAuthenticated && profile
          ? { name: profile.given_name ?? profile.name ?? profile.email ?? 'Signed in', email: profile.email }
          : undefined,
      login: () => {
        sessionStorage.setItem(RETURN_TO, location.pathname);
        void auth.signinRedirect();
      },
      logout: () => {
        void auth.removeUser();
        const back = encodeURIComponent(`${location.origin}/`);
        location.assign(`${COGNITO_DOMAIN}/logout?client_id=${COGNITO_CLIENT_ID}&logout_uri=${back}`);
      },
    };
  }, [auth]);
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  if (!oidc) return <>{children}</>;
  return (
    <AuthProvider {...oidc}>
      <OidcSession>{children}</OidcSession>
    </AuthProvider>
  );
}

/** `/auth/callback`: Cognito sends the browser back here; continue where login started. */
export function AuthCallback() {
  const { loading, user } = useSession();
  if (loading) return <CircularProgress />;
  return <Navigate to={(user && sessionStorage.getItem(RETURN_TO)) || '/'} replace />;
}
