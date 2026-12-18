import { useState, useEffect, useMemo, useCallback } from 'react';
import { MapContainer, TileLayer, Polyline, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { apiUrl } from '../api';
import { reverseGeocode } from '../utils/geocode';

// Fix for default marker icons in Leaflet with React
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Start marker icon (green)
const startIcon = L.divIcon({
  className: 'start-marker',
  html: `<div style="
    width: 24px;
    height: 24px;
    background: #10B981;
    border: 3px solid white;
    border-radius: 50%;
    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-weight: bold;
    font-size: 12px;
  ">S</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

// End marker icon (red)
const endIcon = L.divIcon({
  className: 'end-marker',
  html: `<div style="
    width: 24px;
    height: 24px;
    background: #EF4444;
    border: 3px solid white;
    border-radius: 50%;
    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-weight: bold;
    font-size: 12px;
  ">E</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

// Component to auto-fit map bounds
const MapBounds = ({ positions }) => {
  const map = useMap();
  
  useEffect(() => {
    if (positions.length > 0) {
      const bounds = L.latLngBounds(positions);
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [positions, map]);
  
  return null;
};

const toCoord = (gps) => {
  const lat = Number(gps?.latitude);
  const lng = Number(gps?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
};

/** Drop repeated rows (same time + coordinates) for table and trail. */
const dedupeTrailRecords = (records) => {
  const seen = new Set();
  const unique = [];

  for (const record of records) {
    const gps = record.gps || {};
    const coords = toCoord(gps);
    const time = gps.time != null ? String(gps.time) : '';
    const key = coords
      ? `${record.deviceId ?? ''}|${time}|${coords.lat.toFixed(6)}|${coords.lng.toFixed(6)}`
      : `id:${record._id ?? unique.length}`;

    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(record);
  }

  return unique;
};

/** Slight offset when many rows share the same coordinates so each marker stays visible */
const displayLatLngForRecord = (records) => {
  const stackIndex = new Map();

  return (lat, lng) => {
    const key = `${lat.toFixed(5)}|${lng.toFixed(5)}`;
    const n = stackIndex.get(key) || 0;
    stackIndex.set(key, n + 1);
    if (n === 0) return [lat, lng];

    const angle = (n * 137.508) * (Math.PI / 180);
    const meters = 4 + n * 1.2;
    const dLat = (meters / 111320) * Math.cos(angle);
    const dLng =
      (meters / (111320 * Math.cos((lat * Math.PI) / 180))) * Math.sin(angle);
    return [lat + dLat, lng + dLng];
  };
};

/** One GeoJSON layer = exactly one map marker per table row */
const GpsTrailPointsLayer = ({ records, radius, allPointsMode, onRendered }) => {
  const map = useMap();

  useEffect(() => {
    if (!records?.length) {
      onRendered?.(0);
      return undefined;
    }

    const toDisplay = displayLatLngForRecord(records);
    let placed = 0;

    const featureCollection = {
      type: 'FeatureCollection',
      features: records.map((record, idx) => {
        const coords = toCoord(record.gps);
        if (!coords) return null;
        const { lat, lng } = coords;
        const [dLat, dLng] = toDisplay(lat, lng);
        placed += 1;
        return {
          type: 'Feature',
          properties: {
            row: idx + 1,
            lat,
            lng,
            gps: record.gps || {},
          },
          geometry: {
            type: 'Point',
            coordinates: [dLng, dLat],
          },
        };
      }).filter(Boolean),
    };

    const layer = L.geoJSON(featureCollection, {
      pointToLayer: (_feature, latlng) =>
        L.circleMarker(latlng, {
          radius,
          color: '#ffffff',
          weight: 2,
          fillColor: '#2563eb',
          fillOpacity: 1,
        }),
      onEachFeature: (feature, circleLayer) => {
        const { row, lat, lng, gps } = feature.properties;
        const timeStr = gps.time
          ? new Date(gps.time * 1000).toLocaleString()
          : '—';

        circleLayer.bindPopup(
          `<div style="font-size:13px;line-height:1.45">
            <strong>Point #${row}</strong> (table row ${row})<br/>
            <strong>Latitude:</strong> ${Number(lat).toFixed(6)}<br/>
            <strong>Longitude:</strong> ${Number(lng).toFixed(6)}<br/>
            Time: ${timeStr}<br/>
            Speed: ${gps.speed ?? 0} km/h<br/>
            Direction: ${gps.direction ?? 0}&deg;
          </div>`
        );

        if (allPointsMode) {
          const fewPoints = records.length <= 120;
          circleLayer.bindTooltip(
            `<span style="display:block">Lat: ${Number(lat).toFixed(6)}</span><span>Lng: ${Number(lng).toFixed(6)}</span>`,
            {
              permanent: fewPoints,
              sticky: !fewPoints,
              direction: 'top',
              offset: [0, -6],
              className: 'gps-trail-latlng-tooltip',
              opacity: 0.95,
            }
          );
        }
      },
    });

    layer.addTo(map);
    onRendered?.(placed);

    return () => {
      map.removeLayer(layer);
      onRendered?.(0);
    };
  }, [map, records, radius, allPointsMode, onRendered]);

  return null;
};

const TIME_RANGE_MS = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
};

const LAST_DEVICE_KEY = 'mdvr:lastDeviceId';

const GpsTrackingTrail = ({
  deviceId: deviceIdProp,
  token,
  onBack,
  showBackButton = true,
  autoSelectDevice = false,
  defaultTimeRange = 'all',
  showMapPointsToggle = false,
}) => {
  const [trailData, setTrailData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTimeRange, setSelectedTimeRange] = useState(defaultTimeRange);
  const [endPointAddress, setEndPointAddress] = useState('');
  const [deviceIds, setDeviceIds] = useState([]);
  const [showAllMapPoints, setShowAllMapPoints] = useState(false);
  const [mapMarkersCount, setMapMarkersCount] = useState(0);
  const handleMapMarkersRendered = useCallback((count) => {
    setMapMarkersCount(count);
  }, []);
  const [activeDeviceId, setActiveDeviceId] = useState(() => {
    if (deviceIdProp) return deviceIdProp;
    if (autoSelectDevice && typeof localStorage !== 'undefined') {
      return localStorage.getItem(LAST_DEVICE_KEY) || '';
    }
    return '';
  });

  useEffect(() => {
    if (deviceIdProp) setActiveDeviceId(deviceIdProp);
  }, [deviceIdProp]);

  useEffect(() => {
    if (!autoSelectDevice || deviceIdProp || !token) return;

    let cancelled = false;
    const hasCachedDevice = Boolean(activeDeviceId);

    const loadDevices = async () => {
      try {
        if (!hasCachedDevice) {
          setLoading(true);
        }
        setError('');
        const response = await fetch(apiUrl('/api/devices'), {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        const deviceData = await response.json();
        const list = deviceData.data?.data?.list || deviceData.data?.list || [];

        if (cancelled) return;

        if (!deviceData.success || list.length === 0) {
          setError('No devices found');
          setLoading(false);
          return;
        }

        const ids = list.map((d) => d.deviceId);
        setDeviceIds(ids);
        const pick =
          activeDeviceId && ids.includes(activeDeviceId) ? activeDeviceId : ids[0];
        setActiveDeviceId(pick);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LAST_DEVICE_KEY, pick);
        }
      } catch (err) {
        if (!cancelled) {
          if (!activeDeviceId) {
            setError('Network error. Please try again.');
          }
          console.error('Trail device fetch error:', err);
          setLoading(false);
        }
      }
    };

    loadDevices();

    return () => {
      cancelled = true;
    };
  }, [autoSelectDevice, deviceIdProp, token]);

  useEffect(() => {
    if (activeDeviceId && typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_DEVICE_KEY, activeDeviceId);
    }
  }, [activeDeviceId]);

  useEffect(() => {
    if (!token || !activeDeviceId) return;
    fetchTrailData();
  }, [activeDeviceId, token, selectedTimeRange]);

  const fetchTrailData = async () => {
    try {
      setLoading(true);
      setError('');
      setEndPointAddress('');

      const params = new URLSearchParams({ deviceId: activeDeviceId });
      const nowSec = Math.floor(Date.now() / 1000);
      if (selectedTimeRange !== 'all' && TIME_RANGE_MS[selectedTimeRange]) {
        const fromSec = Math.floor(
          (Date.now() - TIME_RANGE_MS[selectedTimeRange]) / 1000
        );
        params.set('from', String(fromSec));
        params.set('to', String(nowSec));
      }

      const historyResponse = await fetch(
        apiUrl(`/api/gps/mongo-history?${params.toString()}`),
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const historyResult = await historyResponse.json();

      if (historyResult.success) {
        const sortedData = historyResult.data?.data?.list || [];
        setTrailData(sortedData);
      } else {
        setError(historyResult.message || 'Failed to fetch trail data');
      }
    } catch (err) {
      setError('Network error. Please try again.');
      console.error('Trail fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (trailData.length === 0) {
      setEndPointAddress('');
      return;
    }
    const lastPoint = trailData[trailData.length - 1];
    const lat = lastPoint.gps?.latitude;
    const lon = lastPoint.gps?.longitude;
    if (lat == null || lon == null) return;

    let cancelled = false;
    setEndPointAddress('Loading address…');

    reverseGeocode(lat, lon)
      .then((address) => {
        if (!cancelled) setEndPointAddress(address);
      })
      .catch(() => {
        if (!cancelled) setEndPointAddress('Address not available');
      });

    return () => {
      cancelled = true;
    };
  }, [trailData]);

  const formatTime = (timestamp) => {
    return new Date(timestamp * 1000).toLocaleString();
  };

  // Calculate distance between two points (Haversine formula)
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const dedupedTrailData = useMemo(() => dedupeTrailRecords(trailData), [trailData]);

  const validRecords = useMemo(
    () => dedupedTrailData.filter((record) => toCoord(record.gps) != null),
    [dedupedTrailData]
  );

  const positions = useMemo(
    () =>
      validRecords.map((record) => {
        const { lat, lng } = toCoord(record.gps);
        return [lat, lng];
      }),
    [validRecords]
  );

  const mapPointRecords = validRecords;

  const recordsLayerKey = useMemo(() => {
    if (validRecords.length === 0) return '0';
    const first = validRecords[0]?.gps?.time ?? '';
    const last = validRecords[validRecords.length - 1]?.gps?.time ?? '';
    return `${validRecords.length}-${first}-${last}`;
  }, [validRecords]);

  /** Checkbox: Lat/Lng labels on dots (points always match table) */
  const showLatLngLabels = Boolean(showMapPointsToggle && showAllMapPoints);

  // Get statistics
  const stats = useMemo(() => {
    if (trailData.length === 0) return null;
    
    if (validRecords.length === 0) return null;

    const totalDistance = validRecords.reduce((acc, curr, idx) => {
      if (idx === 0) return 0;
      const prev = validRecords[idx - 1];
      const dist = calculateDistance(
        prev.gps.latitude, prev.gps.longitude,
        curr.gps.latitude, curr.gps.longitude
      );
      return acc + dist;
    }, 0);
    
    const avgSpeed =
      validRecords.reduce((acc, curr) => acc + (curr.gps?.speed || 0), 0) / validRecords.length;
    const maxSpeed = Math.max(...validRecords.map((r) => r.gps?.speed || 0));

    return {
      totalPoints: validRecords.length,
      totalDistance: totalDistance.toFixed(2),
      avgSpeed: avgSpeed.toFixed(1),
      maxSpeed: maxSpeed.toFixed(1),
      startTime: validRecords[0].gps?.time ? formatTime(validRecords[0].gps.time) : 'N/A',
      endTime: validRecords[validRecords.length - 1].gps?.time
        ? formatTime(validRecords[validRecords.length - 1].gps.time)
        : 'N/A',
    };
  }, [validRecords]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white p-4 sm:p-6 lg:p-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading GPS trail...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-white p-4 sm:p-6 lg:p-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative mb-4" role="alert">
              <span className="block sm:inline">{error}</span>
            </div>
            {showBackButton && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded"
              >
                Go Back
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center mb-4">
          {showBackButton && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mr-4 p-2 rounded-lg hover:bg-gray-100 transition-colors"
              aria-label="Go back"
            >
              <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              GPS Tracking Trail
            </h1>
            <p className="text-gray-600 mt-2 text-sm sm:text-base lg:text-lg">
              Device: {activeDeviceId} • {validRecords.length} data points
              {dedupedTrailData.length < trailData.length && (
                <span className="text-gray-400">
                  {' '}
                  ({trailData.length - dedupedTrailData.length} duplicates hidden)
                </span>
              )}
            </p>
          </div>
        </div>
        {deviceIds.length > 1 && (
          <select
            value={activeDeviceId}
            onChange={(e) => setActiveDeviceId(e.target.value)}
            className="mt-2 w-full max-w-xs px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
            aria-label="Select device"
          >
            {deviceIds.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Time Range Selector */}
      <div className="mb-6">
        <div className="flex flex-wrap gap-2">
          {['all', '1h', '6h', '24h', '7d'].map((range) => (
            <button
              key={range}
              onClick={() => setSelectedTimeRange(range)}
              className={`px-4 py-2 rounded-lg font-medium transition-all ${
                selectedTimeRange === range
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {range === 'all' ? 'All Time' : 
               range === '1h' ? 'Last 1 Hour' :
               range === '6h' ? 'Last 6 Hours' :
               range === '24h' ? 'Last 24 Hours' : 'Last 7 Days'}
            </button>
          ))}
        </div>
      </div>

      {/* Statistics Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-4">
            <div className="text-sm text-gray-600 mb-1">Total Distance</div>
            <div className="text-2xl font-bold text-gray-900">{stats.totalDistance} km</div>
          </div>
          <div className="bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-xl p-4">
            <div className="text-sm text-gray-600 mb-1">Data Points</div>
            <div className="text-2xl font-bold text-gray-900">{stats.totalPoints}</div>
          </div>
          <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 border border-yellow-200 rounded-xl p-4">
            <div className="text-sm text-gray-600 mb-1">Avg Speed</div>
            <div className="text-2xl font-bold text-gray-900">{stats.avgSpeed} km/h</div>
          </div>
          <div className="bg-gradient-to-br from-purple-50 to-purple-100 border border-purple-200 rounded-xl p-4">
            <div className="text-sm text-gray-600 mb-1">Max Speed</div>
            <div className="text-2xl font-bold text-gray-900">{stats.maxSpeed} km/h</div>
          </div>
        </div>
      )}

      {/* Map */}
      {positions.length > 0 ? (
        <div className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-200 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-gray-200 bg-indigo-50">
            <span className="text-sm font-semibold text-indigo-900">
              Map: {mapMarkersCount} / {validRecords.length} unique points
            </span>
            <span className="text-xs text-indigo-700">
              {mapMarkersCount === validRecords.length
                ? 'Matches table row count'
                : 'Loading markers…'}
            </span>
          </div>
          {showMapPointsToggle && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-200 bg-gray-50">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showAllMapPoints}
                  onChange={(e) => setShowAllMapPoints(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-sm font-medium text-gray-800">
                  Show latitude / longitude label on each point
                </span>
              </label>
              <span className="text-xs text-gray-500">
                Map & table: {validRecords.length} points (1 dot = 1 row)
                {showAllMapPoints ? ' • labels visible' : ' • check box to show Lat/Lng on map'}
              </span>
            </div>
          )}
          <div className="relative h-[500px] sm:h-[600px]">
            <MapContainer
              key={`trail-${activeDeviceId}-${recordsLayerKey}`}
              center={positions[0]}
              zoom={13}
              preferCanvas
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              <MapBounds positions={positions} />

              <Polyline
                positions={positions}
                pathOptions={{
                  color: '#667eea',
                  weight: 4,
                  opacity: 0.75,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />

              {positions.length > 0 && (
                <Marker position={positions[0]} icon={startIcon}>
                  <Popup>
                    <div className="text-sm">
                      <div className="font-bold mb-1">Start Point</div>
                      <div>Time: {stats?.startTime}</div>
                      <div>Lat: {positions[0][0].toFixed(6)}</div>
                      <div>Lng: {positions[0][1].toFixed(6)}</div>
                    </div>
                  </Popup>
                </Marker>
              )}

              {positions.length > 1 && (
                <Marker position={positions[positions.length - 1]} icon={endIcon}>
                  <Popup>
                    <div className="text-sm">
                      <div className="font-bold mb-1">End Point</div>
                      <div>Time: {stats?.endTime}</div>
                      <div>Lat: {positions[positions.length - 1][0].toFixed(6)}</div>
                      <div>Lng: {positions[positions.length - 1][1].toFixed(6)}</div>
                      {endPointAddress && (
                        <div className="mt-2 pt-2 border-t border-gray-200">
                          <div className="font-semibold text-gray-700">Location:</div>
                          <div className="text-gray-600 leading-relaxed">{endPointAddress}</div>
                        </div>
                      )}
                    </div>
                  </Popup>
                </Marker>
              )}

              {mapPointRecords.length > 0 && (
                <GpsTrailPointsLayer
                  key={recordsLayerKey}
                  records={mapPointRecords}
                  radius={6}
                  allPointsMode={showLatLngLabels}
                  onRendered={handleMapMarkersRendered}
                />
              )}
            </MapContainer>
          </div>
        </div>
      ) : (
        <div className="text-center py-12 bg-gray-50 rounded-xl border border-gray-200">
          <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0121 18.382V7.618a1 1 0 01-.553-.894L15 7m0 13V7" />
          </svg>
          <p className="text-gray-600 text-lg">No GPS trail data available</p>
          <p className="text-gray-500 text-sm mt-2">Select a different time range or check back later</p>
        </div>
      )}

      {/* Data Points Table — always shown; map points controlled by checkbox above */}
      {validRecords.length > 0 && (
        <div className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-200">
          <div className="p-4 border-b border-gray-200 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-gray-900">GPS Data Points</h2>
            <span className="text-xs text-gray-500">
              {validRecords.length} rows
              {dedupedTrailData.length < trailData.length &&
                ` (duplicates removed from ${trailData.length} raw)`}
            </span>
          </div>
          <div className="max-h-[400px] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-100 sticky top-0 z-10">
                <tr className="text-left text-gray-700">
                  <th className="px-4 py-3 font-semibold w-12">#</th>
                  <th className="px-4 py-3 font-semibold">Time</th>
                  <th className="px-4 py-3 font-semibold">Latitude</th>
                  <th className="px-4 py-3 font-semibold">Longitude</th>
                  <th className="px-4 py-3 font-semibold">Speed</th>
                  <th className="px-4 py-3 font-semibold">Direction</th>
                  <th className="px-4 py-3 font-semibold">Altitude</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {validRecords.map((record, idx) => {
                  const gps = record.gps || {};
                  const rowKey = `${record._id ?? ''}-${gps.time ?? idx}-${gps.latitude}-${gps.longitude}`;
                  return (
                    <tr key={rowKey} className="hover:bg-blue-50">
                      <td className="px-4 py-2 whitespace-nowrap text-gray-400 font-mono text-xs">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">{gps.time ? formatTime(gps.time) : '—'}</td>
                      <td className="px-4 py-2 font-mono">{(gps.latitude ?? 0).toFixed(6)}</td>
                      <td className="px-4 py-2 font-mono">{(gps.longitude ?? 0).toFixed(6)}</td>
                      <td className="px-4 py-2">{gps.speed ?? 0} km/h</td>
                      <td className="px-4 py-2">{gps.direction ?? 0}°</td>
                      <td className="px-4 py-2">{gps.altitude ?? 0}m</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default GpsTrackingTrail;
