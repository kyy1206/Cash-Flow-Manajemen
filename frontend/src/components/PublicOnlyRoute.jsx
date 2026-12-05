import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const PublicOnlyRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <div role="status">Loading...</div>;
  }

  return isAuthenticated ? <Navigate to="/dashboard" replace /> : children;
};

export default PublicOnlyRoute;
