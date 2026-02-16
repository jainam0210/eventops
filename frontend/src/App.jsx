import React from 'react';
import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import styled from 'styled-components';
import GlobalStyles from './styles/GlobalStyles';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import Dashboard from './pages/Dashboard';
import AdminDashboard from './pages/AdminDashboard';
import OnboardingPage from './pages/OnboardingPage';
import ProfilePage from './pages/ProfilePage';

const Nav = styled.nav`
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 0 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  position: sticky;
  top: 0;
  z-index: 1000;
`;

const NavContainer = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 70px;
`;

const Logo = styled(Link)`
  font-size: 24px;
  font-weight: 700;
  color: white;
  text-decoration: none;
  transition: opacity 0.2s;
  &:hover { opacity: 0.8; }
`;

const NavLinks = styled.div`
  display: flex;
  gap: 16px;
  align-items: center;
`;

const NavLink = styled(Link)`
  color: white;
  text-decoration: none;
  padding: 8px 16px;
  border-radius: 8px;
  font-weight: 500;
  transition: all 0.2s;
  background-color: rgba(255, 255, 255, 0.1);
  &:hover { background-color: rgba(255, 255, 255, 0.2); }
`;

const LogoutBtn = styled.button`
  color: white;
  background-color: rgba(255, 255, 255, 0.1);
  border: 2px solid rgba(255, 255, 255, 0.3);
  padding: 8px 20px;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  &:hover {
    background-color: rgba(255, 255, 255, 0.2);
    border-color: rgba(255, 255, 255, 0.5);
  }
`;

const UserChip = styled.span`
  color: white;
  font-weight: 500;
  padding: 8px 16px;
  background-color: rgba(255, 255, 255, 0.15);
  border-radius: 8px;
`;

const LoadingScreen = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
  font-size: 20px;
  color: #666;
`;

const getHomePath = (role) => {
  switch (role) {
    case 'admin':       return '/admin';
    case 'organizer':   return '/organizer';
    case 'participant': return '/events';
    default:            return '/events';
  }
};

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <LoadingScreen>Loading...</LoadingScreen>;
  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <LoadingScreen>Loading...</LoadingScreen>;
  return isAuthenticated
    ? <Navigate to={getHomePath(user?.role)} replace />
    : children;
};

const RoleRoute = ({ role, children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <LoadingScreen>Loading...</LoadingScreen>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role !== role) return <Navigate to={getHomePath(user?.role)} replace />;
  return children;
};

const DashboardRedirect = () => {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <LoadingScreen>Loading...</LoadingScreen>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePath(user?.role)} replace />;
};

const Navbar = () => {
  const { isAuthenticated, user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  return (
    <Nav>
      <NavContainer>
        <Logo to="/">Event Management</Logo>
        <NavLinks>
          {isAuthenticated ? (
            <>
              <UserChip>{user?.name}</UserChip>
              {user?.role === 'admin' && (
                <NavLink to="/admin">Admin Panel</NavLink>
              )}
              {user?.role === 'organizer' && (
                <NavLink to="/organizer">Dashboard</NavLink>
              )}
              {user?.role === 'participant' && (
                <NavLink to="/events">Events</NavLink>
              )}
              <NavLink to="/profile">Profile</NavLink>
              <LogoutBtn onClick={handleLogout}>Logout</LogoutBtn>
            </>
          ) : (
            <>
              <NavLink to="/login">Login</NavLink>
              <NavLink to="/register">Register</NavLink>
            </>
          )}
        </NavLinks>
      </NavContainer>
    </Nav>
  );
};

function App() {
  return (
    <>
      <GlobalStyles />
      <BrowserRouter>
        <AuthProvider>
          <Navbar />
          <Routes>
            <Route
              path="/login"
              element={<PublicRoute><LoginPage /></PublicRoute>}
            />
            <Route
              path="/register"
              element={<PublicRoute><RegisterPage /></PublicRoute>}
            />
            <Route
              path="/admin"
              element={<RoleRoute role="admin"><AdminDashboard /></RoleRoute>}
            />
            <Route
              path="/organizer"
              element={<RoleRoute role="organizer"><Dashboard /></RoleRoute>}
            />
            <Route
              path="/events"
              element={<ProtectedRoute><Dashboard /></ProtectedRoute>}
            />
            <Route
              path="/onboarding"
              element={<RoleRoute role="participant"><OnboardingPage /></RoleRoute>}
            />
            <Route
              path="/profile"
              element={<ProtectedRoute><ProfilePage /></ProtectedRoute>}
            />
            <Route path="/dashboard" element={<DashboardRedirect />} />
            <Route path="/" element={<DashboardRedirect />} />
            <Route path="*" element={<DashboardRedirect />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </>
  );
}

export default App;
