import { Navigate, Route, Routes } from 'react-router-dom';
import LoginForm from './components/LoginForm';
import Dashboard from './components/Dashboard';
import GpsData from './components/GpsData';
import DeviceStatus from './components/DeviceStatus';
import LiveVideo from './components/LiveVideo';
import AppLayout from './components/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import { AuthProvider } from './contexts/AuthContext';
import './App.css';

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/login"
          element={
            <GuestRoute>
              <LoginForm />
            </GuestRoute>
          }
        />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="gps" element={<GpsData />} />
          <Route path="status" element={<DeviceStatus />} />
          <Route path="live" element={<LiveVideo />} />
          {/* /video/ is TLPlayBackServer on production nginx — do not use that path */}
          <Route path="video" element={<Navigate to="/live" replace />} />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default App;