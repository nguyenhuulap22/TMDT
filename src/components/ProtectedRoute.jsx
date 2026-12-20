import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/useAuthStore';
import { authService } from '../services/authService';

export function ProtectedRoute({ children }) {
  const user = useAuthStore(state=>state.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

export function AdminRoute({ children }) {
  const user = useAuthStore(state=>state.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (
    (location.pathname.startsWith('/admin/components')
      || location.pathname.startsWith('/admin/mascot-templates'))
    && !authService.hasBackendSession()
  ) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (user.role !== 'admin') return <Navigate to="/403" replace />;
  if (user.active === false) return <Navigate to="/login" replace />;
  return children;
}
