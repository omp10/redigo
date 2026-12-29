import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useSettings } from '../../../../shared/context/SettingsContext';
import brandMark from '../../../../assets/redigologo.png';
import taxiImage from '../../../../assets/services/taxi.webp';

const InputField = ({ icon, label, id, trailing, ...props }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-[14px] font-semibold text-slate-800">{label}</label>
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
        {React.createElement(icon, { size: 18 })}
      </span>
      <input
        id={id}
        className="h-12 w-full border border-slate-300 bg-white pl-11 pr-12 text-slate-900 outline-none"
        {...props}
      />
      {trailing}
    </div>
  </div>
);

const AdminLogin = () => {
  const { settings } = useSettings();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const appLogo = settings.general?.logo || settings.customization?.logo || brandMark;
  const appName = settings.general?.app_name || 'Redigo';

  const resetMessages = () => {
    setError('');
  };

  const handleLogin = async (e) => {
    if (e) e.preventDefault();
    setIsLoading(true);
    resetMessages();

    try {
      const response = await adminService.login({ email, password });
      localStorage.setItem('adminToken', response?.data?.token || '');
      localStorage.setItem('adminInfo', JSON.stringify(response?.data?.admin || {}));
      setTimeout(() => navigate('/admin/dashboard'), 300);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid h-screen overflow-y-auto bg-white font-sans lg:grid-cols-[1fr_1.05fr]">
      <main className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-[400px]">
          <button type="button" onClick={() => navigate('/')} className="flex items-center gap-3 rounded-lg">
            <span className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-slate-200 p-1.5">
              <img src={appLogo} alt="" className="h-full w-full object-contain" />
            </span>
            <span className="text-[18px] font-bold tracking-[-0.02em] text-slate-900">{appName}</span>
          </button>

          <h1 className="mt-10 text-2xl font-bold text-slate-900">Sign in to admin</h1>
          <p className="mt-1.5 text-[15px] text-slate-500">Manage rides, drivers, pricing and payouts.</p>

          {error && (
            <div role="alert" className="mt-6 flex items-start gap-2.5 rounded-[10px] border border-rose-200 bg-rose-50 p-3.5 text-[14px] text-rose-800">
              <AlertCircle size={18} className="mt-px shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-7 space-y-5">
            <InputField
              id="admin-email"
              icon={Mail}
              label="Email"
              type="email"
              autoComplete="username"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
              required
            />
            <InputField
              id="admin-password"
              icon={Lock}
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              trailing={(
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              )}
            />

            <button
              type="submit"
              disabled={isLoading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-indigo-600 text-[15px] font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-70"
            >
              {isLoading && <Loader2 className="animate-spin" size={18} />}
              {isLoading ? 'Signing in' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>

      <aside aria-hidden="true" className="relative m-3 hidden overflow-hidden rounded-[24px] bg-[#0C5A31] lg:block">
        <div className="absolute -right-24 top-[22%] h-[560px] w-[560px] rounded-full bg-[#178A49]" />
        <p className="relative max-w-[440px] p-12 text-[38px] font-bold leading-[1.15] tracking-[-0.03em] text-white">
          Your whole fleet, in one place.
        </p>
        <img src={taxiImage} alt="" className="absolute bottom-[20%] right-[8%] w-[62%] max-w-[420px]" />
      </aside>
    </div>
  );
};

export default AdminLogin;
