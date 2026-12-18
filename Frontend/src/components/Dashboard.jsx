import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import DeviceCard from './DeviceCard';
import { apiUrl } from '../api';

const STAT_TONES = {
  purple: {
    card: 'border-purple-100 bg-purple-50',
    bar: 'bg-purple-500',
    icon: 'bg-purple-100 text-purple-600',
  },
  green: {
    card: 'border-emerald-100 bg-emerald-50',
    bar: 'bg-emerald-500',
    icon: 'bg-emerald-100 text-emerald-600',
  },
  amber: {
    card: 'border-amber-100 bg-amber-50',
    bar: 'bg-amber-400',
    icon: 'bg-amber-100 text-amber-600',
  },
};

const StatIcon = ({ name, className = 'w-5 h-5' }) => {
  if (name === 'devices') {
    return (
      <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <rect x="3" y="6" width="13" height="12" rx="2" />
        <path d="M16 10l5-3v10l-5-3" />
      </svg>
    );
  }
  if (name === 'active') {
    return (
      <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M5 13l4 4L19 7" />
      </svg>
    );
  }
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
};

const StatCard = ({ tone, icon, label, value }) => {
  const t = STAT_TONES[tone];
  return (
    <div className={`relative overflow-hidden rounded-2xl border ${t.card} flex items-center gap-4 pl-5 pr-4 py-4`}>
      <span className={`absolute left-0 top-0 h-full w-1.5 ${t.bar}`} />
      <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${t.icon}`}>
        <StatIcon name={icon} />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-900 truncate">{value}</p>
      </div>
    </div>
  );
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    // Get token from localStorage
    const storedToken = localStorage.getItem('authToken');
    if (!storedToken) {
      setError('No authentication token found. Please login again.');
      setLoading(false);
      return;
    }

    setToken(storedToken);
    fetchDevices(storedToken);
  }, []);

  const fetchDevices = async (authToken) => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(apiUrl('/api/devices'), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();

      if (data.success) {
        // Handle both response shapes:
        // { data: { data: { list: [] } } }  — external API
        // { data: { list: [] } }             — mock/db data
        const list =
          data.data?.data?.list ||
          data.data?.list ||
          [];
        setDevices(list);
        console.log('Devices fetched:', data.data);
      } else {
        setError(data.message || 'Failed to fetch devices');
      }
    } catch (err) {
      setError('Network error. Please try again.');
      console.error('Device fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    if (token) {
      fetchDevices(token);
    }
  };

  const filteredDevices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return devices.filter((device) => {
      const matchesFilter =
        filter === 'all' ? true : filter === 'active' ? device.state === 0 : device.state !== 0;
      const matchesQuery =
        !q ||
        [device.plateNumber, device.deviceId, device.sn]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q));
      return matchesFilter && matchesQuery;
    });
  }, [devices, query, filter]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading devices...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative mb-4" role="alert">
            <span className="block sm:inline">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/login', { replace: true })}
            className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg"
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  const activeCount = devices.filter((device) => device.state === 0).length;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6">
      {/* Header */}
      <div className="rounded-2xl border border-gray-200 bg-white px-5 sm:px-6 py-5 mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">MDVR Device Dashboard</h1>
          <p className="text-sm text-gray-500">Manage and monitor your devices</p>
        </div>
        <button
          onClick={handleRefresh}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-semibold py-2.5 px-5 text-sm shadow-md shadow-purple-200 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
            <path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <StatCard tone="purple" icon="devices" label="Total Devices" value={devices.length} />
        <StatCard tone="green" icon="active" label="Active Devices" value={activeCount} />
        <StatCard tone="amber" icon="clock" label="Last Updated" value={new Date().toLocaleTimeString()} />
      </div>

      {/* Device List */}
      <div>
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-lg font-bold text-gray-900">Device List</h2>
          <span className="rounded-full bg-purple-100 text-purple-700 text-xs font-semibold px-2.5 py-0.5">
            {devices.length} {devices.length === 1 ? 'device' : 'devices'}
          </span>
        </div>

        {/* Search + filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-5">
          <div className="relative flex-1">
            <svg className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, ID or serial number"
              className="w-full rounded-xl border border-gray-200 bg-white pl-10 pr-4 py-2.5 text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-300"
            />
          </div>
          <div className="flex gap-2">
            {[
              { key: 'all', label: 'All' },
              { key: 'active', label: 'Active' },
              { key: 'inactive', label: 'Inactive' },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setFilter(option.key)}
                className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                  filter === option.key
                    ? 'bg-purple-100 text-purple-700 border border-purple-100'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {devices.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-gray-200">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">No devices found</h3>
            <p className="mt-1 text-sm text-gray-500">No devices are currently available.</p>
          </div>
        ) : filteredDevices.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-gray-200">
            <h3 className="text-sm font-medium text-gray-900">No matching devices</h3>
            <p className="mt-1 text-sm text-gray-500">Try a different search or filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredDevices.map((device) => (
              <DeviceCard key={device.deviceId} device={device} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
