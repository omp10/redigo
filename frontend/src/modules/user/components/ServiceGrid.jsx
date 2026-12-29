import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useSettings, normalizeAssetUrl } from '../../../shared/context/SettingsContext';
import busImage from '../../../assets/services/bus.webp';
import courierImage from '../../../assets/services/courier.webp';
import moversImage from '../../../assets/services/movers.webp';
import parcelImage from '../../../assets/services/parcel.webp';
import selfDriveImage from '../../../assets/services/self-drive.webp';
import taxiImage from '../../../assets/services/taxi.webp';
import truckImage from '../../../assets/services/truck.webp';

const Motion = motion;

// Shown when the admin has not uploaded an icon or the uploaded one cannot load.
const getFallbackIcon = (module) => {
  const name = String(module?.name || '').toLowerCase();

  if (name.includes('pack') || name.includes('mover')) return moversImage;
  if (module?.service_type === 'bus' || name.includes('bus')) return busImage;
  if (module?.transport_type === 'delivery') {
    if (module.service_type === 'outstation' || module.service_type === 'rental') return truckImage;
    return name.includes('outstation') ? courierImage : parcelImage;
  }
  if (module?.service_type === 'rental') return selfDriveImage;
  return taxiImage;
};

const ServiceTile = ({ icon, fallbackIcon, label, description, path, navState, loading }) => {
  const navigate = useNavigate();
  const [failedIcon, setFailedIcon] = useState('');

  if (loading) {
    return (
      <div className="flex min-h-[128px] animate-pulse flex-col items-center rounded-[18px] border border-slate-200/80 bg-white p-3">
        <div className="h-[60px] w-full rounded-[12px] bg-slate-100" />
        <div className="mt-4 h-3 w-14 rounded-full bg-slate-100" />
      </div>
    );
  }

  const imageSrc = icon && icon !== failedIcon ? icon : fallbackIcon;

  return (
    <Motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      onClick={() => path && navigate(path, navState ? { state: navState } : undefined)}
      className="flex min-h-[128px] w-full flex-col items-center rounded-[18px] border border-slate-200/80 bg-white px-1 pb-3 pt-3 transition-colors hover:border-[#168044]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168044]"
    >
      <span className="flex h-[60px] w-full items-center justify-center">
        <img
          src={imageSrc}
          alt=""
          draggable={false}
          onError={() => icon && setFailedIcon(icon)}
          className="max-h-[58px] max-w-[84px] object-contain mix-blend-multiply"
        />
      </span>
      <span className="mt-2 flex min-h-[34px] items-center justify-center text-center text-[13px] max-[359px]:text-[12px] font-semibold leading-[17px] tracking-[-0.01em] text-slate-800">
        <span className="line-clamp-3">{label}</span>
      </span>
      <span className="sr-only">{description}</span>
    </Motion.button>
  );
};

const ServiceGrid = () => {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  const getServiceKey = (service, index) => {
    if (service?.id) return service.id;

    const label = String(service?.label || '').trim();
    const path = String(service?.path || '').trim();
    return label || path ? `${label || 'service'}-${path || index}` : `service-${index}`;
  };

  const routePrefix = location.pathname.startsWith('/taxi/user') ? '/taxi/user' : '';

  const getNavigationConfig = (module) => {
    if (module.transport_type === 'delivery') {
      return {
        path: `${routePrefix}/parcel/details`,
        navState: {
          serviceType: 'parcel',
          transport_type: 'delivery',
          transportType: 'delivery',
          deliveryScope: 'city',
        },
      };
    }

    if (module.service_type === 'rental') return { path: `${routePrefix}/rental` };
    if (module.service_type === 'outstation') return { path: `${routePrefix}/cab` };
    if (module.service_type === 'bus' || module.name.toLowerCase().includes('bus')) {
      return { path: `${routePrefix}/bus` };
    }
    if (module.service_type === 'pooling' || module.name.toLowerCase().includes('pooling')) {
      return { path: `${routePrefix}/pooling` };
    }
    
    if (module.name.toLowerCase().includes('cab') || module.name.toLowerCase().includes('taxi')) {
      return { path: `${routePrefix}/cab` };
    }
    return { path: `${routePrefix}/ride/select-location` };
  };

  const { modules, loading: settingsLoading } = useSettings();

  useEffect(() => {
    if (settingsLoading) return;
    
    // Only show active modules
    const activeModules = (modules || []).filter(m => m.active);
    
    const mapped = activeModules.map((m) => ({
      ...getNavigationConfig(m),
      icon: normalizeAssetUrl(m.mobile_menu_icon),
      label: m.name,
      description: m.short_description,
      fallbackIcon: getFallbackIcon(m),
      id: m.id || m._id,
    }));
    
    setServices(mapped);
    setLoading(false);
  }, [modules, settingsLoading]);

  return (
    <div className="px-5">
      <Motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05, ease: 'easeOut' }}
        className="pt-2"
      >
        <h2 className="text-[19px] font-bold leading-6 tracking-[-0.02em] text-slate-900">Our services</h2>
        <p className="mt-1 text-[13px] font-medium leading-5 text-slate-500">Choose what you need today</p>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {loading ? (
             [...Array(6)].map((_, i) => <ServiceTile key={i} loading />)
          ) : (
            services.map((service, index) => (
              <ServiceTile key={getServiceKey(service, index)} {...service} />
            ))
          )}
        </div>
      </Motion.section>
    </div>
  );
};

export default ServiceGrid;
