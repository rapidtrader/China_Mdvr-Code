import { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const TOKEN_KEY = 'authToken';
const REMEMBER_KEY = 'authRemember';
const SESSION_KEY = 'authSession';

export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if token exists in localStorage on initial load
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (storedToken) {
      const remember = localStorage.getItem(REMEMBER_KEY);
      const sessionActive = sessionStorage.getItem(SESSION_KEY);

      // "Remember me" unchecked: token is only valid for the browser session
      // in which the user logged in. sessionStorage is cleared when the
      // browser closes, so a missing marker means a fresh session.
      if (remember === '0' && !sessionActive) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REMEMBER_KEY);
      } else {
        sessionStorage.setItem(SESSION_KEY, '1');
        setToken(storedToken);
        setIsAuthenticated(true);
      }
    }
    setLoading(false);
  }, []);

  const login = (authToken, remember = true) => {
    localStorage.setItem(TOKEN_KEY, authToken);
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    sessionStorage.setItem(SESSION_KEY, '1');
    setToken(authToken);
    setIsAuthenticated(true);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REMEMBER_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    setToken('');
    setIsAuthenticated(false);
  };

  const value = {
    isAuthenticated,
    token,
    loading,
    login,
    logout
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
