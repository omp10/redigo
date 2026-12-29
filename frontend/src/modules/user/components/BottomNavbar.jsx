import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bus, Clock, Headphones, Home, User } from 'lucide-react';
import { useSettings, normalizeAssetUrl } from '../../../shared/context/SettingsContext';

const Motion = motion;

const isEnabledFlag = (value) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value === 1;
  }

  const normalized = String(value || '').trim().toLowerCase();
  return ['1', 'true', 'yes', 'on', 'enabled'].includes(normalized);
};

const BottomNavbar = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { settings, modules, loading, hasBootstrapSettings } = useSettings();
  const showBusService = isEnabledFlag(settings.transportRide?.enable_bus_service);
  const busModule = (modules || []).find(m => m.service_type === 'bus' || m.name.toLowerCase() === 'bus');
  const dynamicBusIcon = busModule?.mobile_menu_icon ? normalizeAssetUrl(busModule.mobile_menu_icon) : '';
  const [failedBusIcon, setFailedBusIcon] = useState('');
  const busImageIcon = dynamicBusIcon !== failedBusIcon ? dynamicBusIcon : '';
  const showNavSkeleton = loading && !hasBootstrapSettings;

  const navItems = [
    { icon: Home, label: 'Home', path: '/taxi/user' },
    { icon: Clock, label: 'Rides', path: '/taxi/user/activity' },
    ...(showBusService ? [{ icon: Bus, imageIcon: busImageIcon, label: 'Bus', path: '/taxi/user/bus' }] : []),
    { icon: Headphones, label: 'Support', path: '/taxi/user/support' },
    { icon: User, label: 'Profile', path: '/taxi/user/profile' },
  ];

  const navClass =
    'fixed inset-x-0 bottom-0 z-[100] mx-auto w-full max-w-lg border-t border-slate-200/80 bg-white px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2';

  if (showNavSkeleton) {
    return (
      <nav className={`${navClass} flex`}>
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex h-[52px] flex-1 animate-pulse flex-col items-center justify-center gap-2">
            <div className="h-5 w-5 rounded-full bg-slate-100" />
            <div className="h-2.5 w-10 rounded-full bg-slate-100" />
          </div>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Main" className={`${navClass} flex`}>
      {navItems.map(({ icon: Icon, imageIcon, label, path }) => {
        const isActive =
          path === '/taxi/user'
            ? pathname === path
            : pathname === path || pathname.startsWith(`${path}/`);

        return (
          <button
            key={label}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => navigate(path)}
            className={`flex h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#168044] ${
              isActive ? 'text-[#0F6A37]' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="relative flex h-7 w-14 items-center justify-center">
              {isActive && (
                <Motion.span
                  layoutId="active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  className="absolute inset-0 rounded-full bg-[#DDF3E5]"
                />
              )}
              {imageIcon ? (
                <img
                  src={imageIcon}
                  alt=""
                  onError={() => setFailedBusIcon(imageIcon)}
                  className="relative h-[21px] w-[21px] object-contain"
                  draggable={false}
                />
              ) : (
                <Icon size={21} strokeWidth={isActive ? 2.25 : 1.9} className="relative" />
              )}
            </span>
            <span className={`text-[12px] leading-4 ${isActive ? 'font-semibold' : 'font-medium'}`}>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};

export default BottomNavbar;
