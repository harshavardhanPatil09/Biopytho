import { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import './App.css';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const BatchesPage = lazy(() => import('./pages/BatchesPage'));
const CreateBatchPage = lazy(() => import('./pages/CreateBatchPage'));
const BatchDetailPage = lazy(() => import('./pages/BatchDetailPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh] text-[14px] text-[#737E6D]">
      Loading workspace...
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F7F5EF] text-[14px] text-[#737E6D]">
        Verifying session...
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;

  return (
    <Layout>
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </Layout>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/batches"
            element={
              <ProtectedRoute>
                <BatchesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/batches/create"
            element={
              <ProtectedRoute>
                <CreateBatchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/batches/:id"
            element={
              <ProtectedRoute>
                <BatchDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </Router>
  );
}

export default App;
