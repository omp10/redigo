import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronDown, MapPin, Search, Wallet } from 'lucide-react';
import { getSavedLocationLabel, LOCATION_UPDATED_EVENT } from '../services/locationStore';
import { useSettings } from '../../../shared/context/SettingsContext';
import brandMark from '../../../assets/redigologo.png';
import taxiImage from '../../../assets/services/taxi.webp';

const Motion = motion;

const HeaderGreeting = () => {
  const navigate = useNavigate();
  const { settings, loading, hasBootstrapSettings } = useSettings();
  const appLogo = settings.general?.logo || settings.customization?.logo || settings.general?.favicon || '';
  const appName = settings.general?.app_name || 'App';
  const [locationLabel, setLocationLabel] = useState(getSavedLocationLabel);
  const [failedLogo, setFailedLogo] = useState('');
  const showBrandingSkeleton = loading && !hasBootstrapSettings && !appLogo;
  const logoSrc = appLogo && appLogo !== failedLogo ? appLogo : brandMark;

  useEffect(() => {
    const syncLocationLabel = () => {
      setLocationLabel(getSavedLocationLabel());
    };

    syncLocationLabel();
    window.addEventListener('storage', syncLocationLabel);
    window.addEventListener(LOCATION_UPDATED_EVENT, syncLocationLabel);

    return () => {
      window.removeEventListener('storage', syncLocationLabel);
      window.removeEventListener(LOCATION_UPDATED_EVENT, syncLocationLabel);
    };
  }, []);

  return (
    <header className="px-5 pt-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-slate-200 bg-white p-1.5">
          {showBrandingSkeleton ? (
            <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <img
              src={logoSrc}
              alt={appName}
              onError={() => setFailedLogo(appLogo)}
              className="h-full w-full object-contain"
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate('/ride/select-location')}
          className="min-w-0 flex-1 rounded-lg py-1 text-left transition-opacity active:opacity-70"
        >
          <span className="block text-[12px] font-medium leading-4 text-slate-500">Pickup from</span>
          <span className="mt-0.5 flex items-center gap-1 text-slate-900">
            <MapPin size={15} strokeWidth={2.25} className="shrink-0 text-[#168044]" />
            <span className="truncate text-[15px] font-semibold leading-5 tracking-[-0.01em]">{locationLabel}</span>
            <ChevronDown size={16} strokeWidth={2.25} className="shrink-0 text-slate-400" />
          </span>
        </button>

        <button
          type="button"
          aria-label="Open wallet"
          onClick={() => navigate('/wallet')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-slate-200 bg-white text-slate-800 transition-transform active:scale-95"
        >
          <Wallet size={20} strokeWidth={2} />
        </button>
      </div>

      <Motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="relative mt-5 overflow-hidden rounded-[24px] bg-[#0C5A31] p-5 pb-4"
      >
        <div aria-hidden="true" className="absolute -right-14 -top-20 h-60 w-60 rounded-full bg-[#178A49]" />
        <img
          src={taxiImage}
          alt=""
          draggable={false}
          className="pointer-events-none absolute right-2 top-8 w-[42%] max-w-[180px] object-contain"
        />

        <div className="relative max-w-[55%]">
          <h1 className="text-[25px] font-bold leading-[1.18] tracking-[-0.025em] text-white">
            Where are you going?
          </h1>
          <p className="mt-2 text-[13px] font-medium leading-5 text-emerald-50/85">
            Rides and deliveries in a few taps.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/ride/select-location')}
          className="relative mt-5 flex w-full items-center gap-3 rounded-[16px] bg-white py-2 pl-4 pr-2 text-left transition-transform active:scale-[0.99]"
        >
          <Search size={19} strokeWidth={2.25} className="shrink-0 text-slate-500" />
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-slate-600">Search destination</span>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#168044] text-white">
            <ArrowRight size={19} strokeWidth={2.25} />
          </span>
        </button>
      </Motion.section>
    </header>
  );
};

export default HeaderGreeting;
