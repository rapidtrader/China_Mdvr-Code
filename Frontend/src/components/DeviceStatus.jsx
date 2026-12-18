import { useState, useEffect, useCallback } from 'react';
import { apiUrl } from '../api';
import { useMdvrLive } from '../hooks/useMdvrLive';

const DEVICE_IDS_CACHE_KEY = 'mdvr:deviceIds';

const listFromApiPayload = (payload) =>
  payload?.data?.data?.list || payload?.data?.list || [];

const DeviceStatus = () => {
  const [statusData, setStatusData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const [deviceIds, setDeviceIds] = useState([]);
  const [statusSource, setStatusSource] = useState('');
  const { connected: socketLive, statusList } = useMdvrLive(deviceIds, token);

  const applyStatusList = useCallback((list, source) => {
    if (!Array.isArray(list) || list.length === 0) return;
    setStatusData(list);
    setStatusSource(source);
    setLoading(false);
    setError('');
  }, []);

  const fetchStatusFromVendor = useCallback(async (authToken, ids) => {
    if (!authToken || !ids?.length) return;
    try {
      const response = await fetch(apiUrl('/api/device/states'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ deviceIds: ids }),
      });
      const result = await response.json();
      const list = listFromApiPayload(result);
      if (result.success && list.length > 0) {
        applyStatusList(list, 'live');
      }
    } catch (err) {
      console.error('Vendor device status error:', err);
    }
  }, [applyStatusList]);

  const fetchCachedStatus = useCallback(
    async (authToken) => {
      try {
        const response = await fetch(apiUrl('/api/device/status/db'), {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
        });
        const result = await response.json();
        const list = listFromApiPayload(result);
        if (result.success && list.length > 0) {
          applyStatusList(list, 'cached');
        }
      } catch (err) {
        console.error('Cached device status error:', err);
      }
    },
    [applyStatusList]
  );

  const fetchDeviceIds = useCallback(
    async (authToken) => {
      try {
        setError('');

        const deviceResponse = await fetch(apiUrl('/api/devices'), {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
        });

        const deviceData = await deviceResponse.json();
        const list = deviceData.data?.data?.list || deviceData.data?.list || [];

        if (!deviceData.success || list.length === 0) {
          setLoading(false);
          return;
        }

        const ids = list.map((device) => device.deviceId);
        setDeviceIds(ids);
        localStorage.setItem(DEVICE_IDS_CACHE_KEY, JSON.stringify(ids));

        await fetchStatusFromVendor(authToken, ids);
        setLoading(false);
      } catch (err) {
        console.error('Device status fetch error:', err);
        setLoading(false);
      }
    },
    [fetchStatusFromVendor]
  );

  useEffect(() => {
    const storedToken = localStorage.getItem('authToken');
    if (!storedToken) {
      setError('No authentication token found. Please login again.');
      setLoading(false);
      return;
    }

    setToken(storedToken);

    let cachedIds = [];
    try {
      cachedIds = JSON.parse(localStorage.getItem(DEVICE_IDS_CACHE_KEY) || '[]');
    } catch {
      cachedIds = [];
    }

    if (cachedIds.length > 0) {
      setDeviceIds(cachedIds);
      fetchCachedStatus(storedToken);
      fetchStatusFromVendor(storedToken, cachedIds);
    } else {
      fetchCachedStatus(storedToken);
    }

    fetchDeviceIds(storedToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  useEffect(() => {
    if (statusList.length === 0) return;
    applyStatusList(statusList, 'socket');
  }, [statusList, applyStatusList]);

  const handleRefresh = () => {
    if (!token) return;
    setLoading(true);
    fetchCachedStatus(token);
    const ids =
      deviceIds.length > 0
        ? deviceIds
        : JSON.parse(localStorage.getItem(DEVICE_IDS_CACHE_KEY) || '[]');
    if (ids.length > 0) {
      fetchStatusFromVendor(token, ids);
    }
    fetchDeviceIds(token);
  };

  const getStateColor = (state) => {
    if (state === 1) return 'bg-green-100 text-green-800';
    if (state === 0) return 'bg-red-100 text-red-800';
    return 'bg-yellow-100 text-yellow-800';
  };

  const getStateText = (state) => {
    if (state === 1) return 'Online';
    if (state === 0) return 'Offline';
    return 'Low Power';
  };

  const getAccStateColor = (accState) => {
    return accState === 0 ? 'bg-gray-100 text-gray-800' : 'bg-yellow-100 text-yellow-800';
  };

  const getAccStateText = (accState) => {
    return accState === 0 ? 'ACC OFF' : 'ACC ON';
  };

  if (loading && statusData.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading device status...</p>
        </div>
      </div>
    );
  }

  if (error && statusData.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div
            className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative mb-4"
            role="alert"
          >
            <span className="block sm:inline">{error}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 mt-16 sm:mt-0">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-4 sm:mb-6 space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Device Status</h1>
          <p className="text-gray-600 mt-1 text-sm sm:text-base">
            {socketLive ? 'Live socket connected' : 'Connecting live socket…'}
            {statusSource === 'cached' && ' • Showing cached data, refreshing…'}
            {statusSource === 'live' && ' • Live from vendor API'}
            {statusSource === 'socket' && ' • Live socket update'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded flex items-center text-sm sm:text-base"
        >
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      {/* Status Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 mb-6 sm:mb-8">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-blue-600 rounded-md flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Total Devices</dt>
                  <dd className="text-lg font-medium text-gray-900">{statusData.length}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-green-600 rounded-md flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Online</dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {statusData.filter((device) => device.state === 1).length}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-red-600 rounded-md flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </div>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Offline</dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {statusData.filter((device) => device.state === 0).length}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-yellow-600 rounded-md flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">ACC ON</dt>
                  <dd className="text-lg font-medium text-gray-900">
                    {statusData.filter((device) => device.accState === 1).length}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Device Status Cards - rest unchanged from original */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {statusData.map((status) => (
          <div
            key={status.deviceId}
            className="bg-white overflow-hidden shadow rounded-lg hover:shadow-lg transition-shadow duration-300"
          >
            <div className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 space-y-2 sm:space-y-0">
                <div className="flex-1">
                  <h3 className="text-base sm:text-lg font-medium text-gray-900 truncate">{status.deviceId}</h3>
                  <p className="text-xs sm:text-sm text-gray-500">Device Status Monitor</p>
                </div>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStateColor(status.state)}`}
                >
                  {getStateText(status.state)}
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">ACC State</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getAccStateColor(status.accState)}`}
                  >
                    {getAccStateText(status.accState)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">Device State</span>
                  <span className="text-sm font-medium text-gray-900">{getStateText(status.state)}</span>
                </div>

                <div className="pt-3 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-500">Status Code</span>
                    <span className="text-xs font-mono text-gray-700">{status.state}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DeviceStatus;