import { useState } from 'react';

const Sidebar = ({ activeTab, onTabChange, isOpen, onClose }) => {
  const mdvrItems = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'gps', label: 'Latest GPS Data' },
    { id: 'status', label: 'Device Status' },
    { id: 'video', label: 'Live Video' },
  ];

  const hmi32Items = [
    { id: 'hmi32-monitor', label: 'HMI32 Monitor' },
    { id: 'machine-info', label: 'Machine Info' },
    { id: 'reports', label: 'Reports' },
    { id: 'tbtrack-vehicles', label: 'GPS Vehicles' },
  ];

  const [isMdvrExpanded, setIsMdvrExpanded] = useState(true);
  const [isHmi32Expanded, setIsHmi32Expanded] = useState(false);
  const isMdvrActive = mdvrItems.some((item) => item.id === activeTab);
  const isHmi32Active = hmi32Items.some((item) => item.id === activeTab);

  const handleLogout = () => {
    localStorage.removeItem('authToken');
    window.location.reload();
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <div
        className={`fixed left-0 top-0 h-screen bg-white text-gray-900 z-50 transition-transform duration-300 ease-in-out w-64 transform ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 lg:static lg:z-0`}
      >
        <div className="p-4">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-xl font-bold text-black">MDVR System</h2>
            <button
              onClick={onClose}
              className="lg:hidden p-2 rounded-md hover:bg-gray-100 text-black font-bold"
            >
              ✕
            </button>
          </div>

          <nav className="space-y-2">
            <button
              onClick={() => setIsMdvrExpanded((v) => !v)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors duration-200 ${
                isMdvrActive
                  ? 'bg-indigo-600 text-white'
                  : 'text-black hover:bg-gray-100 hover:text-black'
              }`}
            >
              <span className="font-medium">MDVR</span>
              <span className="text-sm">{isMdvrExpanded ? '▼' : '▶'}</span>
            </button>

            {isMdvrExpanded &&
              mdvrItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    onClose();
                  }}
                  className={`w-full flex items-center px-4 py-3 pl-10 rounded-lg transition-colors duration-200 ${
                    activeTab === item.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-black hover:bg-gray-100 hover:text-black'
                  }`}
                >
                  <span className="font-medium">{item.label}</span>
                </button>
              ))}

            <button
              onClick={() => setIsHmi32Expanded((v) => !v)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors duration-200 ${
                isHmi32Active
                  ? 'bg-indigo-600 text-white'
                  : 'text-black hover:bg-gray-100 hover:text-black'
              }`}
            >
              <span className="font-medium">HMI32</span>
              <span className="text-sm">{isHmi32Expanded ? '▼' : '▶'}</span>
            </button>

            {isHmi32Expanded &&
              hmi32Items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    onClose();
                  }}
                  className={`w-full flex items-center px-4 py-3 pl-10 rounded-lg transition-colors duration-200 ${
                    activeTab === item.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-black hover:bg-gray-100 hover:text-black'
                  }`}
                >
                  <span className="font-medium">{item.label}</span>
                </button>
              ))}
          </nav>
        </div>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-200 space-y-4">
          <div className="text-sm text-black">
            <p className="mb-1">System Status:</p>
            <div className="flex items-center">
              <div className="w-2 h-2 bg-green-400 rounded-full mr-2 animate-pulse" />
              <span>Online</span>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded"
          >
            Logout
          </button>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
