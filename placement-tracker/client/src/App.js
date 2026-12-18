import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationProvider';
import Layout from './components/Layout';
import Loader from './components/Loader';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Students = lazy(() => import('./pages/Students'));
const StudentDetail = lazy(() => import('./pages/StudentDetail'));
const AddStudent = lazy(() => import('./pages/AddStudent'));
const Companies = lazy(() => import('./pages/Companies'));
const AddCompany = lazy(() => import('./pages/AddCompany'));
const Placements = lazy(() => import('./pages/Placements'));
const AddPlacement = lazy(() => import('./pages/AddPlacement'));
const Analytics = lazy(() => import('./pages/Analytics'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Profile = lazy(() => import('./pages/Profile'));
const Interviews = lazy(() => import('./pages/Interviews'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const Contact = lazy(() => import('./pages/Contact'));
const Notifications = lazy(() => import('./pages/Notifications'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const CampusDrives = lazy(() => import('./pages/CampusDrives'));
const CompanyPrepHub = lazy(() => import('./pages/CompanyPrepHub'));
const PlacementCopilot = lazy(() => import('./pages/PlacementCopilot'));
const VerifyOffer = lazy(() => import('./pages/VerifyOffer'));
const HRShortlistPortal = lazy(() => import('./pages/HRShortlistPortal'));

const ThemedToast = () => {
  const { isDark } = useTheme();
  return (
    <ToastContainer
      position="top-right"
      autoClose={3000}
      hideProgressBar={false}
      newestOnTop
      theme={isDark ? 'dark' : 'light'}
      toastStyle={{
        borderRadius: 12,
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: '0.875rem',
      }}
    />
  );
};

const AdminRoute = ({ user, children }) => {
  if (!user || user.role !== 'admin') {
    return <Navigate to="/" replace />;
  }
  return children;
};

const AppRoutes = () => {
  const { user, loading } = useAuth();

  if (loading) return <Loader />;

  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        <Route path="/" element={user ? <Layout /> : <LandingPage />}>
          <Route index element={<Dashboard />} />
          <Route path="drives" element={<CampusDrives />} />
          <Route path="copilot" element={<PlacementCopilot />} />
          <Route path="prep" element={<CompanyPrepHub />} />
          <Route path="students" element={<Students />} />
          <Route path="students/:id" element={<StudentDetail />} />
          <Route path="students/add" element={<AdminRoute user={user}><AddStudent /></AdminRoute>} />
          <Route path="students/edit/:id" element={<AdminRoute user={user}><AddStudent /></AdminRoute>} />
          <Route path="companies" element={<Companies />} />
          <Route path="companies/add" element={<AdminRoute user={user}><AddCompany /></AdminRoute>} />
          <Route path="placements" element={<Placements />} />
          <Route path="placements/add" element={<AdminRoute user={user}><AddPlacement /></AdminRoute>} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="interviews" element={<Interviews />} />
          <Route path="contact" element={<Contact />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
        </Route>

        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />

        {/* Public Offer & Accreditation Audit Verification */}
        <Route path="/verify" element={<VerifyOffer />} />
        <Route path="/verify/:verificationId" element={<VerifyOffer />} />

        {/* Zero-Trust Expiring External HR Shortlist Portal */}
        <Route path="/hr-shortlist/:token" element={<HRShortlistPortal />} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <NotificationProvider>
          <BrowserRouter>
            <AppRoutes />
            <ThemedToast />
          </BrowserRouter>
        </NotificationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
