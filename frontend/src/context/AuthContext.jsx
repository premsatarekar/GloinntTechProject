import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api';
import { queryClient } from '../api/queryClient';
import { KEYS } from '../api/queryKeys';
import { session } from '../api/session';
import { MESSAGES } from '../constants/messages';
import { toast } from '../utils/toast';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(session.getToken());
  const { data: user, error, refetch } = useQuery({
    queryKey: [KEYS.me],
    queryFn: ({ signal }) => authApi.me(signal),
    enabled: Boolean(token),
    staleTime: Infinity,
  });

  useEffect(() => {
    const endSession = () => {
      if (!session.getToken()) return; // several requests can fail at once, react only to the first
      session.clear();
      setToken(null);
      queryClient.clear();
      toast.info(MESSAGES.sessionExpired);
    };
    session.setExpiredHandler(endSession);
  }, []);

  const value = useMemo(() => ({
    user: token ? user : null,
    isLoading: Boolean(token) && !user && !error,
    error: token ? error : null,
    retry: refetch,
    signIn: (result) => {
      queryClient.clear();
      session.setToken(result.token);
      queryClient.setQueryData([KEYS.me], result.user);
      setToken(result.token);
    },
    signOut: () => {
      session.clear();
      setToken(null);
      queryClient.clear();
      toast.info(MESSAGES.signedOut);
    },
    hasRole: (...roles) => roles.includes(user?.role),
  }), [token, user, error, refetch]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
