import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const PlayIcon = () => (
  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
    <path d="M8 5.5v13l11-6.5-11-6.5z" />
  </svg>
);

const GpsIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M12 21s7-6.1 7-11a7 7 0 10-14 0c0 4.9 7 11 7 11z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);

const StatusIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M12 3l7 3v5c0 4.2-2.9 7.7-7 9-4.1-1.3-7-4.8-7-9V6l7-3z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

const DeviceCard = ({ device }) => {
  const navigate = useNavigate();
  const [showDetails, setShowDetails] = useState(false);

  const formatDate = (timestamp) => {
    return new Date(timestamp * 1000).toLocaleString();
  };

  const isActive = device.state === 0;
  const accOff = device.accState === 0;

  const rows = [
    { label: 'Company', value: device.companyName },
    { label: 'Serial Number', value: device.sn },
    { label: 'Max Channels', value: device.maxChannel },
    { label: 'Created', value: formatDate(device.createdAt) },
  ];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm hover:shadow-md transition-shadow duration-300">
      <span className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-indigo-500" />

      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-gray-900 truncate">{device.plateNumber}</h3>
            <p className="text-xs text-gray-500 mt-0.5">Device ID: {device.deviceId}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span className={`rounded-full text-xs font-semibold px-2.5 py-0.5 ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>
              {isActive ? 'Active' : 'Inactive'}
            </span>
            <span className={`rounded-full text-xs font-semibold px-2.5 py-0.5 ${accOff ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>
              ACC: {accOff ? 'OFF' : 'ON'}
            </span>
          </div>
        </div>

        <div className="divide-y divide-dashed divide-gray-200">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="text-gray-500">{row.label}:</span>
              <span className="font-semibold text-gray-900 truncate">{row.value}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => navigate('/live-video')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-blue-100 bg-blue-50 text-blue-600 hover:bg-blue-100 py-2.5 text-xs font-semibold transition-colors"
          >
            <PlayIcon />
            Live Video
          </button>
          <button
            type="button"
            onClick={() => navigate('/gps')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-rose-100 bg-rose-50 text-rose-500 hover:bg-rose-100 py-2.5 text-xs font-semibold transition-colors"
          >
            <GpsIcon />
            GPS
          </button>
          <button
            type="button"
            onClick={() => navigate('/status')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 py-2.5 text-xs font-semibold transition-colors"
          >
            <StatusIcon />
            Status
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="mt-3 w-full rounded-xl bg-purple-100 text-purple-700 hover:bg-purple-200 font-semibold py-2.5 text-sm transition-colors duration-200"
        >
          {showDetails ? 'Hide Details' : 'Show Details'}
        </button>

        {showDetails && (
          <div className="mt-4 pt-4 border-t border-gray-200 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-xs sm:text-sm">
              <div>
                <span className="text-gray-500">Company ID:</span>
                <p className="text-gray-900 font-medium truncate">{device.companyId}</p>
              </div>
              <div>
                <span className="text-gray-500">Fleet ID:</span>
                <p className="text-gray-900 font-medium truncate">{device.fleetId}</p>
              </div>
              <div>
                <span className="text-gray-500">Fleet Name:</span>
                <p className="text-gray-900 font-medium truncate">{device.fleetName || 'N/A'}</p>
              </div>
              <div>
                <span className="text-gray-500">Protocol:</span>
                <p className="text-gray-900 font-medium truncate">{device.protoType}</p>
              </div>
              <div>
                <span className="text-gray-500">Auto Update:</span>
                <p className="text-gray-900 font-medium">{device.isAutoUpdate ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <span className="text-gray-500">Expiration:</span>
                <p className="text-gray-900 font-medium break-words">
                  {device.expirationTime > 0 ? formatDate(device.expirationTime) : 'Never'}
                </p>
              </div>
            </div>

            <div className="pt-2">
              <span className="text-gray-500 text-xs sm:text-sm">Last Updated:</span>
              <p className="text-gray-900 text-xs sm:text-sm break-words">{formatDate(device.updatedAt)}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeviceCard;
