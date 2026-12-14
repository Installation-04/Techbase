import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

const Login = lazy(() => import('./pages/Login'));
const AuthCallback = lazy(() => import('./pages/AuthCallback'));
const Home = lazy(() => import('./pages/Home'));
const Clients = lazy(() => import('./pages/Clients'));
const ClientDetail = lazy(() => import('./pages/ClientDetail'));
const WorkOrders = lazy(() => import('./pages/WorkOrders'));
const WorkOrderDetail = lazy(() => import('./pages/WorkOrderDetail'));
const Procedures = lazy(() => import('./pages/Procedures'));
const Admin = lazy(() => import('./pages/Admin'));
const Journee = lazy(() => import('./pages/Journee'));
const UiKit = lazy(() => import('./pages/UiKit'));

// On a phone, a technician lands on "Ma journée" once per browser session;
// "Accueil" stays reachable from the menu afterwards (Journee sets the flag on mount).
function HomeOrDay() {
  const { user } = useAuth();
  let go = false;
  try {
    go = user?.role !== 'admin'
      && window.matchMedia('(max-width: 767px)').matches
      && !sessionStorage.getItem('journee-landed');
  } catch { /* storage or matchMedia unavailable: show the home page */ }
  return go ? <Navigate to="/journee" replace /> : <Home />;
}

function AdminOnly() {
  return (
    <ProtectedRoute adminOnly>
      <Outlet />
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        {/* One Layout for every signed-in page: it stays mounted while you navigate (sidebar state,
            palette, focus management). Each page renders where <Outlet /> sits inside it. */}
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<HomeOrDay />} />
          <Route path="/journee" element={<Journee />} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/clients/:id" element={<ClientDetail />} />
          <Route path="/work-orders" element={<WorkOrders />} />
          <Route path="/bons-de-service/:id" element={<WorkOrderDetail />} />
          <Route path="/procedures" element={<Procedures />} />
          <Route element={<AdminOnly />}>
            <Route path="/admin" element={<Admin />} />
            {/* Design-system reference for developers: administrators only, not in the menu. */}
            <Route path="/ui-kit" element={<UiKit />} />
          </Route>
        </Route>
        <Route path="/users" element={<Navigate to="/admin?tab=users" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
