import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthProvider';
import ProtectedRoute from './components/ProtectedRoute';
import PublicOnlyRoute from './components/PublicOnlyRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import BusinessDashboard from './pages/BusinessDashboard';
import BusinessWorkspace from './pages/BusinessWorkspace';
import Subscriptions from './pages/Subscriptions';
import Reports from './pages/Reports';
import NotificationHistory from './pages/NotificationHistory';
import LandingPage from './pages/LandingPage';
import AuditTrail from './pages/AuditTrail';
import BusinessSettings from './pages/BusinessSettings';
import ProfileSecurity from './pages/ProfileSecurity';
import './App.css';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
          <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />
          <Route path="/setup" element={<Navigate to="/register" replace />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <BusinessDashboard />
              </ProtectedRoute>
            }
          />
          {['transactions', 'wallets', 'requests', 'reconciliations'].map((path) => (
            <Route
              key={path}
              path={`/${path}`}
              element={<ProtectedRoute><BusinessWorkspace /></ProtectedRoute>}
            />
          ))}
          <Route
            path="/debts"
            element={
              <ProtectedRoute roles={['owner', 'supervisor']}>
                <BusinessWorkspace />
              </ProtectedRoute>
            }
          />
          {['users'].map((path) => (
            <Route
              key={path}
              path={`/${path}`}
              element={
                <ProtectedRoute roles={['owner']}>
                  <BusinessWorkspace />
                </ProtectedRoute>
              }
            />
          ))}
          <Route
            path="/settings"
            element={
              <ProtectedRoute roles={['owner']}>
                <BusinessSettings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfileSecurity />
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit"
            element={
              <ProtectedRoute roles={['owner']}>
                <AuditTrail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/budgets"
            element={
              <ProtectedRoute roles={['owner', 'supervisor']}>
                <BusinessWorkspace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/categories"
            element={
              <ProtectedRoute roles={['owner']}>
                <BusinessWorkspace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/expenses"
            element={
              <Navigate to="/transactions" replace />
            }
          />
          <Route
            path="/expenses/manual"
            element={
              <Navigate to="/transactions" replace />
            }
          />
          <Route
            path="/expenses/ocr"
            element={
              <Navigate to="/transactions" replace />
            }
          />
          <Route
            path="/subscriptions"
            element={
              <ProtectedRoute>
                <Subscriptions />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <Reports />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationHistory />
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<PublicOnlyRoute><LandingPage /></PublicOnlyRoute>} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
