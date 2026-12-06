import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, onApiEvent, tokenStore } from '../api';
import { useRouter } from '../router';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { navigate } = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState(null);

  const boot = useCallback(() => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setBootError(null);
    api.me()
      .then(setUser)
      .catch((e) => {
        // Only a rejected session signs the user out; a network problem keeps the session.
        if (e.status === 401 || e.status === 403) tokenStore.clear();
        else setBootError(e);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(boot, [boot]);

  // Session ended on the server (401): go to sign-in with a message.
  useEffect(() => onApiEvent('unauthorized', () => {
    setUser(null);
    navigate('/login?expired=1', { replace: true });
  }), [navigate]);

  const accept = ({ token, user: u }) => {
    tokenStore.set(token);
    setUser(u);
    return u;
  };

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* sign out locally even if the server is unreachable */
    }
    tokenStore.clear();
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  const value = {
    user,
    loading,
    bootError,
    retryBoot: boot,
    setUser,
    login: async (d) => accept(await api.login(d)),
    register: async (d) => accept(await api.register(d)),
    logout,
    clearLocal: () => {
      tokenStore.clear();
      setUser(null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
