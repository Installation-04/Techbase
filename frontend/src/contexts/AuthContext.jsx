import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { shouldForceLogout } from '../lib/http.mjs';
import { setUser as setOfflineUser } from '../lib/offline/manager';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const doLogout = () => {
    // The data downloaded for offline use goes away with the session (a shared phone keeps nothing).
    try { setOfflineUser(null, { forget: JSON.parse(localStorage.getItem('user') || 'null')?.id }); } catch { /* ignore */ }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (token && savedUser) {
      try {
        const saved = JSON.parse(savedUser);
        setUser(saved);
        setOfflineUser(saved?.id);
        axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      } catch {
        // A damaged saved session is the same as no session: show the sign-in page.
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
    setLoading(false);

    const interceptor = axios.interceptors.response.use(
      res => res,
      err => {
        // Only an expired session logs out. A refused login/registration (or SSO
        // token) is reported by its own page; a hard reload would wipe the message.
        if (shouldForceLogout(err)) {
          doLogout();
          window.location.href = '/login?error=expired';
        }
        return Promise.reject(err);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, []);

  const applySession = (token, user) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    setUser(user);
    setOfflineUser(user?.id);
    return user;
  };

  const login = async (email, password) => {
    const response = await axios.post('/api/users/login', { email, password });
    return applySession(response.data.token, response.data.user);
  };

  const register = async (email, password, name) => {
    const response = await axios.post('/api/users/register', { email, password, name });
    return applySession(response.data.token, response.data.user);
  };

  // Used by the SSO callback page: a token is handed off in the URL
  // fragment, but the user profile still needs to be fetched.
  const loginWithToken = async (token) => {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    const response = await axios.get('/api/users/me');
    return applySession(token, response.data);
  };

  const logout = doLogout;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-fg">
        <p role="status" className="text-section">Chargement…</p>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, login, register, loginWithToken, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
