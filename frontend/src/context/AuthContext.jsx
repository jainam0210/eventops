/**
 * Authentication Context
 * Global state management for user authentication
 * Provides user data, token, and authentication functions across the app
 */

import React, { createContext, useState, useContext, useEffect } from 'react';
import { authAPI } from '../services/api';

/**
 * Create Authentication Context
 */
const AuthContext = createContext(null);

/**
 * AuthProvider Component
 * Wraps the app to provide authentication state and functions
 * 
 * @param {Object} props - Component props
 * @param {ReactNode} props.children - Child components
 */
export const AuthProvider = ({ children }) => {
  // State Management
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  /**
   * Initialize authentication state from localStorage on mount
   * This persists login across page refreshes
   */
  useEffect(() => {
    const initializeAuth = () => {
      try {
        const storedToken = localStorage.getItem('token');
        const storedUser = localStorage.getItem('user');

        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(JSON.parse(storedUser));
          setIsAuthenticated(true);

          // Optional: Verify token is still valid by fetching user profile
          verifyToken(storedToken);
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
        // Clear corrupted data
        logout();
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, []);

  /**
   * Verify Token Validity
   * Checks if stored token is still valid by making an API call
   * 
   * @param {string} tokenToVerify - JWT token to verify
   */
  const verifyToken = async (tokenToVerify) => {
    try {
      const response = await authAPI.getMe();
      
      // Update user data with fresh data from server
      if (response.data.success) {
        setUser(response.data.data);
        localStorage.setItem('user', JSON.stringify(response.data.data));
      }
    } catch (error) {
      console.error('Token verification failed:', error);
      // Token is invalid, logout user
      logout();
    }
  };

  /**
   * Login Function
   * Saves token and user data to state and localStorage
   * 
   * @param {string} newToken - JWT token from login response
   * @param {Object} userData - User profile data
   */
  const login = (newToken, userData) => {
    try {
      // Update state
      setToken(newToken);
      setUser(userData);
      setIsAuthenticated(true);

      // Persist to localStorage
      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(userData));

      console.log('✅ Login successful:', userData.email);
    } catch (error) {
      console.error('Error during login:', error);
      throw error;
    }
  };

  /**
   * Logout Function
   * Clears all authentication data from state and localStorage
   */
  const logout = () => {
    try {
      // Clear state
      setToken(null);
      setUser(null);
      setIsAuthenticated(false);

      // Clear localStorage
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      console.log('✅ Logout successful');
    } catch (error) {
      console.error('Error during logout:', error);
    }
  };

  /**
   * Update User Function
   * Updates user data in state and localStorage
   * Useful after profile updates
   * 
   * @param {Object} updatedUserData - New user data
   */
  const updateUser = (updatedUserData) => {
    try {
      setUser(updatedUserData);
      localStorage.setItem('user', JSON.stringify(updatedUserData));
      console.log('✅ User data updated');
    } catch (error) {
      console.error('Error updating user:', error);
    }
  };

  /**
   * Context Value
   * All values and functions exposed to consuming components
   */
  const value = {
    // State
    user,
    token,
    isAuthenticated,
    loading,

    // Functions
    login,
    logout,
    updateUser,
    verifyToken,
  };

  // Don't render children until auth state is initialized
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

/**
 * Custom Hook: useAuth
 * Provides easy access to authentication context
 * 
 * @returns {Object} Authentication state and functions
 * @throws {Error} If used outside AuthProvider
 * 
 * @example
 * const { user, isAuthenticated, login, logout } = useAuth();
 */
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};

/**
 * Higher-Order Component: withAuth
 * Wraps a component to ensure user is authenticated
 * Redirects to login if not authenticated
 * 
 * @param {Component} Component - Component to protect
 * @returns {Component} Protected component
 * 
 * @example
 * export default withAuth(Dashboard);
 */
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
