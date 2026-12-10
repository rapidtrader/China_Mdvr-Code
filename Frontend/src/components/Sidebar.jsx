import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { MDVR_NAV_ITEMS } from '../navigation';

const Sidebar = ({ isOpen, onClose }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [isMdvrExpanded, setIsMdvrExpanded] = useState(true);
  const isMdvrActive = MDVR_NAV_ITEMS.some((item) => location.pathname === item.path);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }) =>
    `w-full flex items-center px-4 py-3 pl-10 rounded-lg transition-colors duration-200 ${
      isActive ? 'bg-indigo-600 text-white' : 'text-black hover:bg-gray-100 hover:text-black'
    }`;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={onClose}
          role="presentation"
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
              type="button"
              onClick={onClose}
              className="lg:hidden p-2 rounded-md hover:bg-gray-100 text-black font-bold"
              aria-label="Close menu"
            >
              ✕
            </button>
          </div>

          <nav className="space-y-2">
            <button
              type="button"
              onClick={() => setIsMdvrExpanded((v) => !v)}
              className={`w-full flex items-center px-4 py-3 rounded-lg transition-colors duration-200 ${
                isMdvrActive
                  ? 'bg-indigo-600 text-white'
                  : 'text-black hover:bg-gray-100 hover:text-black'
              }`}
            >
              <span className="font-medium">MDVR</span>
            </button>

            {isMdvrExpanded &&
              MDVR_NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={linkClass}
                  onClick={onClose}
                >
                  <span className="font-medium">{item.label}</span>
                </NavLink>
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
            type="button"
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