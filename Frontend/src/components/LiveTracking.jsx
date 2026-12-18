import { Navigate } from 'react-router-dom';
import GpsTrackingTrail from './GpsTrackingTrail';

/** Sidebar module: opens GPS Tracking Trail directly (no GPS Data cards). */
const LiveTracking = () => {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('authToken') : '';

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <GpsTrackingTrail
      token={token}
      autoSelectDevice
      showBackButton={false}
      defaultTimeRange="24h"
      showMapPointsToggle
    />
  );
};

export default LiveTracking;