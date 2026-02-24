

import React, { createContext, useState, useContext, useEffect } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

// Provides auth state and login/logout helpers to the component tree
export const AuthProvider = ({ children }) => {
  
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  

  useEffect(() => {
    // Checks stored credentials and fetches the latest user profile from the server
    const initializeAuth = () => {
      try {
        const storedToken = localStorage.getItem('token');
        const storedUser = localStorage.getItem('user');

        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(JSON.parse(storedUser));
          setIsAuthenticated(true);

          
          verifyToken(storedToken);
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
        
        logout();
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, []);

  

  // Calls /api/auth/me to confirm the token is still valid and refreshes stored user data
  const verifyToken = async (tokenToVerify) => {
    try {
      const response = await authAPI.getMe();
      
      
      if (response.data.success) {
        setUser(response.data.data);
        localStorage.setItem('user', JSON.stringify(response.data.data));
      }
    } catch (error) {
      console.error('Token verification failed:', error);
      
      logout();
    }
  };

  

  // Saves the token and user to state and localStorage after a successful login
  const login = (newToken, userData) => {
    try {
      
      setToken(newToken);
      setUser(userData);
      setIsAuthenticated(true);

      
      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(userData));
    } catch (error) {
      console.error('Error during login:', error);
      throw error;
    }
  };

  

  // Clears user state and removes credentials from localStorage
  const logout = () => {
    try {
      
      setToken(null);
      setUser(null);
      setIsAuthenticated(false);

      
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch (error) {
      console.error('Error during logout:', error);
    }
  };

  

  // Replaces the stored user object with updated data in both state and localStorage
  const updateUser = (updatedUserData) => {
    try {
      setUser(updatedUserData);
      localStorage.setItem('user', JSON.stringify(updatedUserData));
    } catch (error) {
      console.error('Error updating user:', error);
    }
  };

  

  const value = {
    
    user,
    token,
    isAuthenticated,
    loading,

    
    login,
    logout,
    updateUser,
    verifyToken,
  };

  
  if (loading) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        fontSize: '20px',
        color: '#666'
      }}>
        Loading...
      </div>
    );
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Returns the auth context value; throws if called outside an AuthProvider
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};

// HOC that redirects to login if the wrapped component is accessed without auth
export const withAuth = (Component) => {
  return (props) => {
    const { isAuthenticated, loading } = useAuth();

    if (loading) {
      return <div>Loading...</div>;
    }

    if (!isAuthenticated) {
      window.location.href = '/login';
      return null;
    }

    return <Component {...props} />;
  };
};

export default AuthContext;
