import React, { createContext, useState, useEffect } from 'react';
import { authAPI } from '../lib/api';

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('biophyto_token')));

  useEffect(() => {
    const token = localStorage.getItem('biophyto_token');
    if (token) {
      authAPI.me()
        .then((res) => setUser(res.data))
        .catch(() => {
          localStorage.removeItem('biophyto_token');
          setUser(null);
        })
        .finally(() => setLoading(false));
    }

    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('biophyto:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('biophyto:unauthorized', handleUnauthorized);
  }, []);

  const login = async (username, password) => {
    const res = await authAPI.login(username, password);
    localStorage.setItem('biophyto_token', res.data.access_token);
    const meRes = await authAPI.me();
    setUser(meRes.data);
    return meRes.data;
  };

  const register = async (username, password) => {
    await authAPI.register(username, password);
    return login(username, password);
  };

  const logout = () => {
    localStorage.removeItem('biophyto_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
