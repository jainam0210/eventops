import React from 'react';
import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import Dashboard from './pages/Dashboard';
import AdminDashboard from './pages/AdminDashboard';
import ManageOrganizers from './pages/admin/ManageOrganizers';
import PasswordResetRequests from './pages/admin/PasswordResetRequests';
import OnboardingPage from './pages/OnboardingPage';
import ProfilePage from './pages/ProfilePage';
import CreateEventPage from './pages/organizer/CreateEventPage';
import OrganizerEventDetail from './pages/organizer/OrganizerEventDetail';
import OrganizerDashboard from './pages/organizer/OrganizerDashboard';
import ManageEvent from './pages/organizer/ManageEvent';
import CreateEditEvent from './pages/organizer/CreateEditEvent';
import OngoingEvents from './pages/organizer/OngoingEvents';
import OrganizerProfile from './pages/organizer/OrganizerProfile';
import BrowseEvents from './pages/BrowseEvents';
import EventDetails from './pages/EventDetails';
import TeamChatPage from './pages/TeamChatPage';
import ParticipantDashboard from './pages/ParticipantDashboard';
import NotificationsPage from './pages/NotificationsPage';
import OrganizersList from './pages/OrganizersList';
import OrganizerDetail from './pages/OrganizerDetail';
import Navbar from './components/Navbar';
import './styles/global.css';
import './styles/App.css';

/* ================================================================
   HELPERS
   ================================================================ */

const getHomePath = (role) => {
  switch (role) {
    case 'admin':       return '/admin';
    case 'organizer':   return '/organizer';
    case 'participant': return '/my-events';
    default:            return '/my-events';
  }
};

/* ================================================================
   ROUTE GUARDS
   ================================================================ */

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <div className="loading-screen">Loading...</div>;
  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <div className="loading-screen">Loading...</div>;
  return isAuthenticated
    ? <Navigate to={getHomePath(user?.role)} replace />
    : children;
};

const RoleRoute = ({ role, children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <div className="loading-screen">Loading...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role !== role) return <Navigate to={getHomePath(user?.role)} replace />;
  return children;
};

const DashboardRedirect = () => {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <div className="loading-screen">Loading...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePath(user?.role)} replace />;
};

/* ================================================================
   APP
   ================================================================ */

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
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
            path="/admin/organizers"
            element={<RoleRoute role="admin"><ManageOrganizers /></RoleRoute>}
          />
          <Route
            path="/admin/password-resets"
            element={<RoleRoute role="admin"><PasswordResetRequests /></RoleRoute>}
          />
          <Route
            path="/organizer"
            element={<RoleRoute role="organizer"><OrganizerDashboard /></RoleRoute>}
          />
          <Route
            path="/organizer/create-event"
            element={<RoleRoute role="organizer"><CreateEventPage /></RoleRoute>}
          />
          <Route
            path="/organizer/events/:id"
            element={<RoleRoute role="organizer"><OrganizerEventDetail /></RoleRoute>}
          />
          <Route
            path="/organizer/manage/:id"
            element={<RoleRoute role="organizer"><ManageEvent /></RoleRoute>}
          />
          <Route
            path="/organizer/edit/:id"
            element={<RoleRoute role="organizer"><CreateEditEvent /></RoleRoute>}
          />
          <Route
            path="/organizer/ongoing"
            element={<RoleRoute role="organizer"><OngoingEvents /></RoleRoute>}
          />
          <Route
            path="/organizer/profile"
            element={<RoleRoute role="organizer"><OrganizerProfile /></RoleRoute>}
          />
          <Route
            path="/my-events"
            element={<RoleRoute role="participant"><ParticipantDashboard /></RoleRoute>}
          />
          <Route
            path="/notifications"
            element={<RoleRoute role="participant"><NotificationsPage /></RoleRoute>}
          />
          <Route
            path="/events"
            element={<ProtectedRoute><BrowseEvents /></ProtectedRoute>}
          />
          <Route
            path="/events/:id"
            element={<ProtectedRoute><EventDetails /></ProtectedRoute>}
          />
          <Route
            path="/events/:eventId/team-chat"
            element={<ProtectedRoute><TeamChatPage /></ProtectedRoute>}
          />
          <Route
            path="/clubs"
            element={<ProtectedRoute><OrganizersList /></ProtectedRoute>}
          />
          <Route
            path="/clubs/:id"
            element={<ProtectedRoute><OrganizerDetail /></ProtectedRoute>}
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
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
