import { useNavigate, NavLink } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { MDVR_NAV_ITEMS } from '../navigation';

const NAV_STYLES = {
  '/dashboard': {
    icon: 'grid',
    tint: 'bg-purple-100 text-purple-600',
    solid: 'bg-gradient-to-br from-purple-500 to-indigo-500 text-white',
    active: 'bg-purple-50 text-purple-700',
  },
  '/gps': {
    icon: 'gps',
    tint: 'bg-rose-100 text-rose-500',
    solid: 'bg-rose-500 text-white',
    active: 'bg-rose-50 text-rose-600',
  },
  '/live-tracking': {
    icon: 'trail',
    tint: 'bg-orange-100 text-orange-600',
    solid: 'bg-orange-500 text-white',
    active: 'bg-orange-50 text-orange-700',
  },
  '/status': {
    icon: 'status',
    tint: 'bg-emerald-100 text-emerald-600',
    solid: 'bg-emerald-500 text-white',
    active: 'bg-emerald-50 text-emerald-700',
  },
  '/live-video': {
    icon: 'video',
    tint: 'bg-blue-100 text-blue-600',
    solid: 'bg-blue-500 text-white',
    active: 'bg-blue-50 text-blue-700',
  },
};

const NavIcon = ({ name, className = 'w-4 h-4' }) => {
  const common = {
    className,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    viewBox: '0 0 24 24',
  };

  switch (name) {
    case 'grid':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'gps':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="0.5" fill="currentColor" />
        </svg>
      );
    case 'status':
      return (
        <svg {...common}>
          <path d="M12 3l7 3v5c0 4.2-2.9 7.7-7 9-4.1-1.3-7-4.8-7-9V6l7-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'video':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M10 9.5l5 2.5-5 2.5v-5z" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'trail':
      return (
        <svg {...common}>
          <path d="M3 18l5-5 4 4 9-11" />
          <circle cx="18" cy="5" r="2" fill="currentColor" stroke="none" />
        </svg>
      );
    default:
      return null;
  }
};

const Sidebar = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
          role="presentation"
        />
      )}

      <aside
        className={`fixed left-0 top-0 h-screen w-64 z-50 transition-transform duration-300 ease-in-out transform ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 lg:static lg:z-0`}
      >
        <div className="h-full p-3">
          <div className="h-full flex flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            {/* Brand */}
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <rect x="3" y="6" width="13" height="12" rx="2" />
                  <path d="M16 10l5-3v10l-5-3" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="font-bold text-gray-900 leading-tight truncate">MDVR System</p>
                <p className="text-xs text-gray-500 truncate">Fleet video recorder</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="lg:hidden ml-auto p-1.5 rounded-md hover:bg-gray-100 text-gray-500"
                aria-label="Close menu"
              >
                ✕
              </button>
            </div>

            {/* Section label */}
            <p className="px-1 mb-2 text-xs font-semibold tracking-wider text-gray-400 uppercase">MDVR</p>

            {/* Nav */}
            <nav className="flex-1 space-y-1.5 overflow-y-auto">
              {MDVR_NAV_ITEMS.map((item) => {
                const style = NAV_STYLES[item.path] || {};
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors duration-200 ${
                        isActive ? style.active : 'text-gray-700 hover:bg-gray-50'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive ? style.solid : style.tint
                          }`}
                        >
                          <NavIcon name={style.icon} />
                        </span>
                        <span className={`text-sm ${isActive ? 'font-semibold' : 'font-medium'}`}>
                          {item.label}
                        </span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>

            {/* Footer */}
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-green-100 bg-green-50 px-3 py-2.5">
                <p className="text-xs text-gray-500 mb-1">System Status</p>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                  <span className="text-sm font-semibold text-green-600">Online</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full rounded-xl border border-red-100 bg-red-50 hover:bg-red-100 text-red-600 font-semibold py-2.5 text-sm transition-colors duration-200"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
