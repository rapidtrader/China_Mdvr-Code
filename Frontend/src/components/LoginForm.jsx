import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { apiUrl } from '../api';

const SAVED_CREDENTIALS_KEY = 'mdvrSavedCredentials';

const readSavedCredentials = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_CREDENTIALS_KEY));
    if (parsed && typeof parsed.username === 'string') return parsed;
  } catch {
    // ignore malformed / missing data
  }
  return null;
};

const LoginForm = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formData, setFormData] = useState(() => {
    const saved = readSavedCredentials();
    return {
      username: saved?.username || '',
      password: saved?.password || ''
    };
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    // Clear error when user starts typing
    if (error) setError('');
    if (success) setSuccess('');
  };

  const extractLoginMessage = (payload) => {
    const candidates = [
      payload?.message,
      payload?.error?.message,
      payload?.error?.msg,
      payload?.data?.message,
      payload?.data?.msg,
      typeof payload?.error === 'string' ? payload.error : null
    ].filter(Boolean);

    return candidates[0] || 'Login failed';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(apiUrl('/api/login'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData)
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        setError(extractLoginMessage(data));
        return;
      }

      if (data.success) {
        setSuccess('Login successful!');
        
        // Debug: Log the full response structure
        console.log('Full login response:', JSON.stringify(data, null, 2));
        console.log('Response type:', typeof data);
        console.log('Has data property:', 'data' in data);
        console.log('Data property type:', typeof data.data);
        console.log('Data property:', data.data);
        
        // Extract token from response - check all possible locations
        let authToken = null;
        
        // Check the structure based on your API response
        if (data && data.data && typeof data.data === 'object' && data.data.token) {
          authToken = data.data.token;
          console.log('Found token at data.data.token:', authToken);
        } else if (data && data.token) {
          authToken = data.token;
          console.log('Found token at data.token:', authToken);
        } else if (data && data.data && data.data.data && data.data.data.token) {
          authToken = data.data.data.token;
          console.log('Found token at data.data.data.token:', authToken);
        }
        
        // Log all possible token locations for debugging
        console.log('Token locations check:');
        console.log('- data.data?.data?.token:', data?.data?.data?.token);
        console.log('- data.data?.token:', data?.data?.token);
        console.log('- data.token:', data?.token);
        console.log('- data.data keys:', data?.data ? Object.keys(data.data) : 'no data.data');
        console.log('- data keys:', data ? Object.keys(data) : 'no data');
        
        if (authToken) {
          if (rememberMe) {
            localStorage.setItem(SAVED_CREDENTIALS_KEY, JSON.stringify({
              username: formData.username,
              password: formData.password
            }));
          } else {
            localStorage.removeItem(SAVED_CREDENTIALS_KEY);
          }
          login(authToken, rememberMe);
          const redirectTo = location.state?.from?.pathname || '/dashboard';
          navigate(redirectTo, { replace: true });
        } else {
          setError('Login successful but no token received');
          console.log('No token found in any expected location');
        }
      } else {
        setError(extractLoginMessage(data));
      }
    } catch (err) {
      setError('Network error. Please try again.');
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-100 via-gray-100 to-sky-200 px-4 py-10 sm:py-16">
      <div className="relative w-full max-w-[420px]">
        <div className="relative overflow-hidden rounded-3xl border border-gray-200 bg-gray-100 px-7 sm:px-9 py-9 sm:py-10 shadow-[0_24px_60px_-20px_rgba(79,70,229,0.25)]">
          {/* Decorative grid at the top */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-56"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(99,102,241,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.09) 1px, transparent 1px)',
              backgroundSize: '34px 34px',
              maskImage: 'radial-gradient(ellipse 75% 60% at 50% 0%, #000 25%, transparent 70%)',
              WebkitMaskImage: 'radial-gradient(ellipse 75% 60% at 50% 0%, #000 25%, transparent 70%)',
            }}
          />

          <div className="relative">
            {/* Brand + heading */}
            <div className="flex flex-col items-center text-center mb-7">
              <div className="flex items-center gap-2 mb-5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                    <rect x="3" y="6" width="13" height="12" rx="2" />
                    <path d="M16 10l5-3v10l-5-3" />
                  </svg>
                </div>
                <span className="text-xl font-bold text-gray-900">MDVR System</span>
              </div>
              <h1 className="text-2xl sm:text-[26px] font-bold text-gray-900 mb-1.5">Welcome back</h1>
              <p className="text-sm text-gray-500">Please enter your details to sign in</p>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label htmlFor="username" className="block text-xs font-medium text-gray-700 mb-1.5">
                  Username
                </label>
                <input
                  id="username"
                  name="username"
                  autoComplete="username"
                  type="text"
                  required
                  className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300"
                  placeholder="Enter your username"
                  value={formData.username}
                  onChange={handleChange}
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-medium text-gray-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    autoComplete="current-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300"
                    placeholder="••••••••••"
                    value={formData.password}
                    onChange={handleChange}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858 3.029a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M3 3l18 18" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 text-xs text-gray-600 select-none">
                  <input
                    type="checkbox"
                    className="w-3.5 h-3.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  Remember me
                </label>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg" role="alert">
                  <span className="block">{error}</span>
                </div>
              )}

              {success && (
                <div className="bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg" role="alert">
                  <span className="block">{success}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-gray-900 hover:bg-black text-white text-sm font-semibold py-3 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="flex items-center">
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Signing in...
                  </span>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>

          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginForm;
