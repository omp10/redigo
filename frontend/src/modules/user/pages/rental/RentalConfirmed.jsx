import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, MapPin, Clock, Camera, Home, Upload, XCircle } from 'lucide-react';
import { useSettings } from '../../../../shared/context/SettingsContext';
import { userService } from '../../services/userService';
import { saveCurrentRide, clearCurrentRide } from '../../services/currentRideService';
import { getAdvancePaid } from './rentalAdvance';
import { formatOvertimeRate, formatTimer, getRentalTimer } from '../../../../shared/utils/rentalTimer';
import toast from 'react-hot-toast';

const buildRentalBookingPayload = ({
  state,
  vehicle,
  bookingReference,
}) => ({
  bookingReference,
  vehicleTypeId: vehicle.id || vehicle._id,
  pickupDateTime: state.pickup,
  returnDateTime: state.returnTime,
  totalCost: Number(state.totalCost || 0),
  payableNow: Number(state.deposit || 0),
  advancePaymentLabel: state.vehicle?.advancePayment?.label || 'Advance booking payment',
  paymentStatus: state.paymentStatus || 'pending',
  paymentMethod: state.paymentMethod || '',
  paymentMethodLabel: state.paymentMethodLabel || '',
  payment: state.payment || {
    provider: state.paymentMethodLabel ? 'razorpay' : 'manual',
    status: state.paymentStatus || 'pending',
    amount: Number(state.deposit || 0),
    currency: 'INR',
  },
  kycCompleted: true,
  kycDocuments: state.rentalKyc?.documents || null,
  selectedPackage: state.selectedPackage
    ? {
        id: state.selectedPackage.id || state.selectedPackage._id || '',
        label: state.selectedPackage.label || '',
        durationHours: Number(state.selectedPackage.durationHours || 0),
        price: Number(state.selectedPackage.price || 0),
      }
    : null,
  serviceLocation: state.serviceLocation
    ? {
        id: state.serviceLocation.id || state.serviceLocation._id || '',
        name: state.serviceLocation.name || '',
        address: state.serviceLocation.address || '',
        city: state.serviceLocation.city || state.serviceLocation.country || '',
        latitude: state.serviceLocation.latitude,
        longitude: state.serviceLocation.longitude,
        distanceKm: state.serviceLocation.distanceKm,
      }
    : null,
});

const formatDateTime = (value) => {
  const parsed = value ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return 'Not set';
  return parsed.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

const FALLBACK_DURATION_HOURS = {
  Hourly: 1,
  'Half-Day': 6,
  Daily: 24,
};

const durationSuffix = (hours) => {
  const value = Number(hours || 0);
  if (value <= 1) return '/hr';
  if (value <= 12) return `/${value}hr`;
  return '/day';
};

const resolveRentalPricingSummary = ({
  ride = {},
  vehicle = null,
  duration = 'Hourly',
} = {}) => {
  const selectedPackage = ride?.selectedPackage || null;
  const fallbackVehiclePrice =
    Number(vehicle?.prices?.[duration] || 0) ||
    Number(ride?.totalCost || 0) ||
    Number(ride?.advancePaid || ride?.payableNow || 0) ||
    0;
  const basePrice = Math.max(
    Number(ride?.basePrice || 0),
    Number(selectedPackage?.price || 0),
    fallbackVehiclePrice,
  );
  const includedHours = Math.max(
    Number(ride?.includedHours || 0),
    Number(selectedPackage?.durationHours || 0),
    Number(ride?.requestedHours || 0) > 0 && Number(ride?.extraHourRate || selectedPackage?.extraHourPrice || 0) <= 0
      ? Number(ride?.requestedHours || 0)
      : 0,
    Number(FALLBACK_DURATION_HOURS[duration] || 1),
  );
  const extraHourRate = Math.max(
    Number(ride?.extraHourRate || 0),
    Number(selectedPackage?.extraHourPrice || 0),
    0,
  );

  return {
    label: selectedPackage?.label || duration,
    basePrice,
    includedHours,
    extraHourRate,
    suffix: durationSuffix(selectedPackage?.durationHours || includedHours),
  };
};

const computeRentalLiveCharge = (ride = {}, pricingSummary = {}, elapsedSeconds = 0) => {
  const elapsedHours = Math.max(0, Number(elapsedSeconds || 0) / 3600);
  const basePrice = Math.max(
    Number(pricingSummary?.basePrice || 0),
    Number(ride?.advancePaid || ride?.payableNow || 0),
    0,
  );
  const includedHours = Math.max(1, Number(pricingSummary?.includedHours || 0));
  const extraHourRate = Math.max(0, Number(pricingSummary?.extraHourRate || 0));
  const packageCharge = elapsedHours <= includedHours
    ? basePrice
    : basePrice + Math.ceil(Math.max(0, elapsedHours - includedHours)) * extraHourRate;

  return Math.max(Number(ride?.advancePaid || ride?.payableNow || 0), packageCharge);
};

const RentalConfirmed = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings } = useSettings();
  const appName = settings.general?.app_name || 'App';
  const routePrefix = location.pathname.startsWith('/taxi/user') ? '/taxi/user' : '';
  const state = location.state || {};
  const [clockNow, setClockNow] = useState(() => Date.now());

  const rentalStatus = String(state?.liveStatus || state?.status || '').toLowerCase();
  // Pending and approved bookings are not running rides: they show the request screen below.
  const activeRentalRide =
    state?.serviceType === 'rental' &&
    state?.rideId &&
    (!['pending', 'confirmed', 'cancelled'].includes(rentalStatus))
      ? state
      : null;
  const isCompletedRentalRide = Boolean(activeRentalRide?.completedAt || state?.summaryMode === 'completed');
  
  useEffect(() => {
    if (isCompletedRentalRide) {
      clearCurrentRide();
    }
  }, [isCompletedRentalRide]);

  useEffect(() => {
    if (activeRentalRide && !isCompletedRentalRide) {
      saveCurrentRide(activeRentalRide);
    }
  }, [activeRentalRide, isCompletedRentalRide]);
  const isEndRequestPending = String(activeRentalRide?.status || '').toLowerCase() === 'end_requested' && !isCompletedRentalRide;
  const [distanceToHub, setDistanceToHub] = useState(null);
  const [locationError, setLocationError] = useState(null);

  useEffect(() => {
    if (!activeRentalRide || isCompletedRentalRide || isEndRequestPending) return undefined;

    let watchId;
    const hubLat = activeRentalRide?.serviceLocation?.latitude;
    const hubLon = activeRentalRide?.serviceLocation?.longitude;

    if (navigator.geolocation && hubLat && hubLon) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const dist = calculateDistance(pos.coords.latitude, pos.coords.longitude, hubLat, hubLon);
          setDistanceToHub(dist);
          setLocationError(null);
        },
        (err) => {
          console.error('Location error:', err);
          setLocationError('Location is off, so the distance to the pickup center is not shown.');
        },
        { enableHighAccuracy: true },
      );
    }

    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId);
    };
  }, [activeRentalRide, isCompletedRentalRide, isEndRequestPending]);

  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // meters
    const q1 = (lat1 * Math.PI) / 180;
    const q2 = (lat2 * Math.PI) / 180;
    const dq = ((lat2 - lat1) * Math.PI) / 180;
    const dl = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dq / 2) * Math.sin(dq / 2) + Math.cos(q1) * Math.cos(q2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const isWithinHubRange = distanceToHub !== null && distanceToHub <= 100;

  useEffect(() => {
    if (!activeRentalRide || isCompletedRentalRide || isEndRequestPending) return undefined;

    const timer = window.setInterval(() => {
      setClockNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeRentalRide, isCompletedRentalRide, isEndRequestPending]);

  // Bookings opened from Rides carry the saved record instead of the booking form state.
  const savedVehicle = state.vehicleName
    ? { name: state.vehicleName, image: state.vehicleImage || '', vehicleCategory: state.vehicleCategory || '' }
    : null;
  const vehicle = state.vehicle || savedVehicle;
  const pickup = state.pickup || state.pickupDateTime;
  const returnTime = state.returnTime || state.returnDateTime;
  const deposit = Number(state.deposit ?? state.payableNow ?? 0);
  const {
    duration,
    totalCost,
    serviceLocation,
    selectedPackage,
    paymentMethodLabel,
    bookingReference,
  } = state;
  const bookingPricingSummary = resolveRentalPricingSummary({
    ride: { ...state, advancePaid: deposit },
    vehicle,
    duration: duration || 'Hourly',
  });
  const liveElapsedSeconds = activeRentalRide?.assignedAt
    ? Math.max(1, Math.floor((clockNow - new Date(activeRentalRide.assignedAt || activeRentalRide.createdAt).getTime()) / 1000))
    : Number(activeRentalRide?.elapsedMinutes || 0) * 60;
  const liveElapsedMinutes = Math.max(1, Math.ceil(liveElapsedSeconds / 60));

  const liveElapsedLabel = `${Math.floor(liveElapsedSeconds / 3600)}h ${String(Math.floor((liveElapsedSeconds % 3600) / 60)).padStart(2, '0')}m ${String(liveElapsedSeconds % 60).padStart(2, '0')}s`;
  const activePricingSummary = useMemo(
    () =>
      resolveRentalPricingSummary({
        ride: activeRentalRide || {},
        vehicle: activeRentalRide?.assignedVehicle || activeRentalRide?.vehicle || state.vehicle,
        duration: state.duration || 'Hourly',
      }),
    [activeRentalRide, state.duration, state.vehicle],
  );

  // Older bookings have no timer settings and keep the per-hour calculation.
  const timer = activeRentalRide ? getRentalTimer(activeRentalRide, clockNow) : null;
  const liveCharge = timer
    ? timer.totalCharge
    : activeRentalRide
    ? computeRentalLiveCharge(activeRentalRide, activePricingSummary, liveElapsedSeconds)
    : 0;
  const completedCharge = Number(activeRentalRide?.finalCharge || activeRentalRide?.fare || 0);
  const activeVehicleImage = activeRentalRide?.assignedVehicle?.image || activeRentalRide?.vehicle?.image || state.vehicle?.image;
  const activeVehicleName = activeRentalRide?.assignedVehicle?.name || activeRentalRide?.vehicle?.name || state.vehicle?.name || 'Rental Vehicle';
  const activeVehicleCategory = activeRentalRide?.assignedVehicle?.vehicleCategory || activeRentalRide?.driver?.vehicle || state.vehicle?.vehicleCategory || 'Rental';
  const [conditionPhoto, setConditionPhoto] = useState(null);
  const [resolvedBookingReference, setResolvedBookingReference] = useState(bookingReference || '');
  const [endingRide, setEndingRide] = useState(false);
  const inputRef = useRef();
  const bookingId = resolvedBookingReference || `RNT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  useEffect(() => {
    if (activeRentalRide) {
      setResolvedBookingReference(activeRentalRide.bookingReference || '');
      return undefined;
    }

    let mounted = true;

    const ensureRentalBookingRequest = async () => {
      const alreadySaved = state.bookingRequest?.id || state.bookingRequest?._id || bookingReference;
      const canPersist =
        vehicle &&
        pickup &&
        returnTime &&
        ['paid', 'not_required'].includes(String(state.paymentStatus || '').toLowerCase());

      if (alreadySaved || !canPersist) {
        return;
      }

      try {
        const response = await userService.createRentalBookingRequest(
          buildRentalBookingPayload({
            state,
            vehicle,
            bookingReference: '',
          }),
        );
        const saved = response?.data || response || {};
        if (mounted && saved.bookingReference) {
          setResolvedBookingReference(saved.bookingReference);
        }
      } catch (error) {
        console.error('Could not persist rental booking from confirmation page', error);
      }
    };

    ensureRentalBookingRequest();

    return () => {
      mounted = false;
    };
  }, [activeRentalRide, bookingReference, pickup, returnTime, state, vehicle]);

  const [request, setRequest] = useState(() => state.bookingRequest || (state.status ? state : null));
  const requestStatus = String(request?.status || 'pending').toLowerCase();
  const isAdvanceUnverified = deposit > 0 && (request?.paymentStatus || state.paymentStatus) === 'pending';
  const isCashDue =
    isAdvanceUnverified && (request?.payment?.provider || state.payment?.provider) === 'cash';
  const isReviewScreen = !activeRentalRide && Boolean(vehicle);
  const activeStatus = activeRentalRide && !isCompletedRentalRide ? String(activeRentalRide.status || '') : '';
  const activePaymentStatus = activeRentalRide?.paymentStatus;

  // Keep the approval status live while this screen is open.
  useEffect(() => {
    if ((!isReviewScreen && !activeStatus) || !resolvedBookingReference || requestStatus === 'cancelled') return undefined;

    let mounted = true;
    const syncRequest = async () => {
      try {
        const response = await userService.getMyRentalBookings({ page: 1, limit: 20 });
        const results = response?.data?.results || response?.results || [];
        const latest = results.find((item) => item.bookingReference === resolvedBookingReference);
        if (!mounted || !latest) return;

        if (activeStatus && latest.status === activeStatus && latest.paymentStatus === activePaymentStatus) return;

        if (['assigned', 'end_requested', 'completed'].includes(latest.status)) {
          navigate(location.pathname, {
            replace: true,
            state: {
              ...latest,
              serviceType: 'rental',
              rideId: latest.id,
              summaryMode: latest.status === 'completed' ? 'completed' : undefined,
            },
          });
          return;
        }
        setRequest(latest);
      } catch {
        // Try again on the next tick.
      }
    };

    syncRequest();
    const intervalId = window.setInterval(syncRequest, 10000);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, [activePaymentStatus, activeStatus, isReviewScreen, location.pathname, navigate, requestStatus, resolvedBookingReference]);

  const finalTotal = useMemo(() => {
    if (isCompletedRentalRide) {
      return completedCharge;
    }
    return liveCharge;
  }, [completedCharge, isCompletedRentalRide, liveCharge]);

  if (!vehicle && !activeRentalRide) {
    navigate(`${routePrefix}/rental`);
    return null;
  }

  const handleEndRide = async () => {
    if (!activeRentalRide?.rideId) return;

    try {
      setEndingRide(true);
      const response = await userService.endRentalRide(activeRentalRide.rideId);
      const payload = response?.data || null;
      const nextRideState = {
        ...activeRentalRide,
        ...payload,
        rideId: payload?.id || activeRentalRide.rideId,
        fare: payload?.finalCharge || payload?.rideMetrics?.currentCharge || finalTotal,
        completionRequestedAt: payload?.completionRequestedAt || new Date().toISOString(),
        status: payload?.status || 'end_requested',
        liveStatus: payload?.status || 'end_requested',
        finalCharge: payload?.finalCharge || payload?.rideMetrics?.currentCharge || finalTotal,
        finalElapsedMinutes: payload?.finalElapsedMinutes || payload?.rideMetrics?.elapsedMinutes || liveElapsedMinutes,
        };
      saveCurrentRide(nextRideState);
      navigate(`${routePrefix}/rental/confirmed`, {
        replace: true,
        state: nextRideState,
      });
    } catch (error) {
      toast.error(error?.message || 'Could not send the end ride request. Try again.');
    } finally {
      setEndingRide(false);
    }
  };

  if (activeRentalRide) {
    return (
      <div className="min-h-screen bg-[linear-gradient(180deg,#F8FAFC_0%,#F3F4F6_38%,#EEF2F7_100%)] max-w-lg mx-auto font-sans pb-28 relative overflow-hidden">
        <div className="absolute -top-16 right-[-40px] h-44 w-44 rounded-full bg-emerald-100/60 blur-3xl pointer-events-none" />

        <div className="px-5 pt-14 space-y-5">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col items-center text-center gap-3 py-5"
          >
            <div className={`w-16 h-16 rounded-full flex items-center justify-center shadow-[0_8px_24px_rgba(16,185,129,0.15)] ${isCompletedRentalRide ? 'bg-emerald-50' : 'bg-orange-50'}`}>
              <CheckCircle2 size={32} className={isCompletedRentalRide ? 'text-emerald-500' : 'text-orange-500'} strokeWidth={2} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500/80">
                {isCompletedRentalRide ? 'Ride Completed' : isEndRequestPending ? 'End request sent' : 'Rental In Progress'}
              </p>
              <h1 className="text-[22px] font-extrabold text-slate-950 tracking-tight mt-0.5">
                {isCompletedRentalRide ? 'Final rental total' : isEndRequestPending ? 'Waiting for admin approval' : timer?.isOvertime ? 'Your booked time is over' : timer ? 'Your rental has started' : 'Vehicle assigned'}
              </h1>
              <p className="text-[12px] font-bold text-slate-400 mt-1">
                Booking ID: <span className="text-slate-700 font-bold">{activeRentalRide.bookingReference || bookingId}</span>
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="rounded-[20px] border border-white/80 bg-white/90 shadow-[0_4px_14px_rgba(15,23,42,0.05)] overflow-hidden"
          >
            <div className="px-5 py-4 flex items-center gap-4 bg-[#F6FBF8]">
              {activeVehicleImage ? (
                <img src={activeVehicleImage} alt={activeVehicleName} className="h-16 w-20 object-contain drop-shadow-lg shrink-0" />
              ) : (
                <div className="h-16 w-20 rounded-2xl bg-white/70 shrink-0" />
              )}
              <div>
                <p className="text-[15px] font-bold text-slate-950">{activeVehicleName}</p>
                <p className="text-[11px] font-medium text-slate-500/80 mt-0.5">{activeVehicleCategory}</p>
              </div>
            </div>
            <div className="px-5 py-4 space-y-3 border-t border-slate-50">
              {timer && !isCompletedRentalRide ? (
                <div className={`rounded-[14px] px-4 py-4 text-center ${timer.isOvertime ? 'bg-rose-50' : 'bg-[#EEF7F1]'}`}>
                  <p className="text-[14px] font-medium text-slate-700">{timer.isOvertime ? 'Extra time' : 'Time left'}</p>
                  <p
                    className={`mt-1 text-[38px] font-bold leading-none tabular-nums ${timer.isOvertime ? 'text-rose-700' : 'text-[#0C5A31]'}`}
                    role="timer"
                  >
                    {formatTimer(timer.isOvertime ? timer.overtimeSeconds : timer.remainingSeconds)}
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
                    {timer.isOvertime
                      ? `${timer.isStopped ? 'Timer stopped. ' : ''}₹${timer.extraCharge.toLocaleString('en-IN')} added${timer.isStopped ? '' : ' so far'}, ${formatOvertimeRate(activeRentalRide.overtime)}`
                      : timer.isStopped
                        ? 'Timer stopped'
                        : `After this, ${formatOvertimeRate(activeRentalRide.overtime)} is added`}
                  </p>
                </div>
              ) : null}
              {!timer ? (
              <div className="flex items-center justify-between rounded-[14px] bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500/80">Time Elapsed</p>
                  <p className="mt-1 text-[18px] font-extrabold text-slate-950">{liveElapsedLabel}</p>
                </div>
                <Clock size={18} className="text-orange-500" />
              </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[14px] bg-slate-50 px-4 py-3">
                  <p className="text-[10px] font-bold text-slate-400">Paid</p>
                  <p className="mt-1 text-[16px] font-black text-emerald-600">₹{getAdvancePaid(activeRentalRide).toFixed(0)}</p>
                </div>
                <div className="rounded-[14px] bg-slate-50 px-4 py-3">
                  <p className="text-[10px] font-medium text-slate-400">{isCompletedRentalRide ? 'Final total' : isEndRequestPending ? 'Frozen total for review' : 'Charge till now'}</p>
                  <p className="mt-1 text-[16px] font-bold text-slate-900">₹{finalTotal.toFixed(0)}</p>
                </div>
              </div>
              <div className="rounded-[14px] bg-slate-50 px-4 py-3">
                <p className="text-[10px] font-bold text-slate-400">{isCompletedRentalRide ? 'Final payable balance' : isEndRequestPending ? 'Pending settlement after review' : 'Current remaining due'}</p>
                <p className="mt-1 text-[16px] font-black text-slate-900">
                  ₹{Math.max(0, finalTotal - getAdvancePaid(activeRentalRide)).toFixed(0)}
                </p>
              </div>
              <div className="rounded-[14px] bg-slate-50 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500/80">Pricing Plan</p>
                    <p className="mt-1 text-[14px] font-bold text-slate-950">
                      {activePricingSummary.label} - ₹{Number(timer ? timer.bookedCharge : activePricingSummary.basePrice || 0).toFixed(0)}
                      {timer ? null : <span className="ml-1 text-[11px] font-medium text-slate-400">{activePricingSummary.suffix}</span>}
                    </p>
                    <p className="mt-1 text-[11px] font-bold text-slate-500">
                      {timer
                        ? `${Number(activeRentalRide.requestedHours || 0)} hr booked, then ${formatOvertimeRate(activeRentalRide.overtime)}`
                        : `Includes ${Number(activePricingSummary.includedHours || 0)} hr${Number(activePricingSummary.includedHours || 0) === 1 ? '' : 's'}${
                            Number(activePricingSummary.extraHourRate || 0) > 0
                              ? `, then ₹${Number(activePricingSummary.extraHourRate || 0).toFixed(0)}/extra hr`
                              : ' with no extra-hour charge'
                          }`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold text-slate-400">{timer ? 'Extra time' : 'Live billed'}</p>
                    <p className="mt-1 text-[16px] font-black text-slate-900">₹{(timer ? Math.max(0, finalTotal - timer.bookedCharge) : liveCharge).toFixed(0)}</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <MapPin size={13} className="text-orange-400 shrink-0" />
                <p className="text-[11px] font-black text-slate-700">
                  {activeRentalRide.serviceLocation?.name || `${appName} Hub`}
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="flex items-start gap-3 rounded-[16px] border border-white/80 bg-white/90 px-4 py-3.5 shadow-[0_4px_14px_rgba(15,23,42,0.04)]"
          >
            <div className="w-8 h-8 rounded-[10px] bg-emerald-50 flex items-center justify-center shrink-0">
              <CheckCircle2 size={15} className="text-emerald-500" strokeWidth={2} />
            </div>
            <p className="text-[12px] font-bold text-slate-500 leading-relaxed">
              {isCompletedRentalRide
                ? `Your rental ride has ended. Final total is ₹${finalTotal.toFixed(0)} and the remaining amount is payable at drop-off.`
                : isEndRequestPending
                  ? 'Your request has been sent to the admin. The timer and charge have stopped. The rental is completed when the admin confirms the vehicle is returned.'
                  : timer
                    ? timer.isOvertime
                      ? 'Return the vehicle to the pickup center now. The extra charge stops when you end the ride.'
                      : 'Return the vehicle to the pickup center before the time ends to avoid extra charges.'
                    : `Your rental is active now. The live charge keeps updating based on elapsed time until you end the ride.`}
            </p>
          </motion.div>
        </div>

        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg px-5 pb-6 pt-3 bg-gradient-to-t from-[#EEF2F7] via-[#F3F4F6]/95 to-transparent pointer-events-none z-30">
          {isCompletedRentalRide || isEndRequestPending ? (
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => navigate(routePrefix || '/user')}
              className="pointer-events-auto w-full bg-[#168044] py-4 rounded-[18px] text-[15px] font-black text-white shadow-[0_8px_24px_rgba(15,23,42,0.18)] flex items-center justify-center gap-2"
            >
              <Home size={16} strokeWidth={2.5} /> {isCompletedRentalRide ? 'Back to Home' : 'Track from Home'}
            </motion.button>
          ) : (
            <div className="pointer-events-auto w-full space-y-3">
              {distanceToHub !== null && !isWithinHubRange ? (
                <p className="rounded-[14px] border border-amber-100 bg-amber-50 px-4 py-2 text-center text-[13px] text-amber-900">
                  You are {distanceToHub >= 1000 ? `${(distanceToHub / 1000).toFixed(1)} km` : `${Math.round(distanceToHub)} m`} from the pickup center. Return the vehicle there before you end the ride.
                </p>
              ) : null}
              {locationError ? (
                <p className="rounded-[14px] border border-slate-200 bg-white px-4 py-2 text-center text-[13px] text-slate-600">{locationError}</p>
              ) : null}
              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={handleEndRide}
                disabled={endingRide}
                className="w-full bg-[#168044] py-4 rounded-[18px] text-[15px] font-black text-white shadow-[0_8px_24px_rgba(15,23,42,0.18)] flex items-center justify-center gap-2 disabled:opacity-50 disabled:grayscale-[0.5]"
              >
                <CheckCircle2 size={16} strokeWidth={2.5} /> {endingRide ? 'Sending request...' : 'End ride'}
              </motion.button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#F8FAFC_0%,#F3F4F6_38%,#EEF2F7_100%)] max-w-lg mx-auto font-sans pb-28 relative overflow-hidden">
      <div className="absolute -top-16 right-[-40px] h-44 w-44 rounded-full bg-emerald-100/60 blur-3xl pointer-events-none" />

      <div className="px-5 pt-14 space-y-5">
        <div className="flex flex-col items-center gap-3 py-6 text-center" role="status">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-full ${
              requestStatus === 'cancelled'
                ? 'bg-rose-50 text-rose-600'
                : requestStatus === 'confirmed'
                  ? 'bg-[#E3F3E9] text-[#168044]'
                  : 'bg-amber-50 text-amber-600'
            }`}
          >
            {requestStatus === 'cancelled' ? (
              <XCircle size={32} />
            ) : requestStatus === 'confirmed' ? (
              <CheckCircle2 size={32} />
            ) : (
              <Clock size={32} />
            )}
          </div>
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-slate-950">
              {requestStatus === 'cancelled'
                ? 'Booking not approved'
                : requestStatus === 'confirmed'
                  ? 'Booking approved'
                  : 'Request sent for approval'}
            </h1>
            <p className="mx-auto mt-1.5 max-w-[320px] text-[14px] leading-relaxed text-slate-600">
              {requestStatus === 'cancelled'
                ? request?.cancelReason || 'The admin could not approve this booking.'
                : requestStatus === 'confirmed'
                  ? 'Collect your vehicle from the pickup center at the booked time.'
                  : 'The admin is checking your documents. Your rental time starts when the request is approved.'}
            </p>
            {resolvedBookingReference ? (
              <p className="mt-2 text-[13px] text-slate-500">
                Booking ID <span className="font-semibold text-slate-800">{resolvedBookingReference}</span>
              </p>
            ) : null}
          </div>
        </div>

        {requestStatus !== 'cancelled' ? (
          <ol className="rounded-[20px] border border-slate-200/70 bg-white px-5 py-4">
            {[
              ['Request sent', true],
              ['Admin approval', requestStatus === 'confirmed'],
              ['Rental time starts', false],
            ].map(([label, done], index, list) => {
              const isCurrent = !done && list.slice(0, index).every(([, previousDone]) => previousDone);
              return (
                <li key={label} className="flex items-center gap-3 py-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${
                      done ? 'bg-[#168044] text-white' : isCurrent ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {done ? <CheckCircle2 size={16} /> : index + 1}
                  </span>
                  <span className={`flex-1 text-[14px] ${done || isCurrent ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{label}</span>
                  <span className="text-[13px] text-slate-500">{done ? 'Done' : isCurrent ? 'Waiting' : ''}</span>
                </li>
              );
            })}
          </ol>
        ) : null}

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-[20px] border border-white/80 bg-white/90 shadow-[0_4px_14px_rgba(15,23,42,0.05)] overflow-hidden"
        >
          <div
            className="px-5 py-4 flex items-center gap-4"
            style={{ background: '#F6FBF8' }}
          >
            {vehicle.image ? (
              <img src={vehicle.image} alt={vehicle.name} className="h-16 w-20 shrink-0 object-contain" />
            ) : null}
            <div>
              <p className="text-[15px] font-black text-slate-900">{vehicle.name}</p>
              <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                {selectedPackage?.label || duration}
              </p>
            </div>
          </div>
          <div className="px-5 py-4 space-y-2.5 border-t border-slate-50">
            <div className="flex items-center gap-2.5">
              <Clock size={13} className="text-slate-400 shrink-0" />
              <div>
                <p className="text-[11px] font-black text-slate-700">
                  Pickup: {formatDateTime(pickup)}
                </p>
                <p className="text-[11px] font-bold text-slate-400">
                  Return: {formatDateTime(returnTime)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin size={13} className="text-orange-400 shrink-0" />
              <p className="text-[11px] font-black text-slate-700">
                {serviceLocation?.name || `${appName} Hub`}
              </p>
            </div>
            <div className="border-t border-slate-50 pt-2.5 flex justify-between">
              <div>
                <p className="text-[10px] font-bold text-slate-400">Rental cost</p>
                <p className="text-[15px] font-black text-slate-900">₹{totalCost}</p>
                <p className="mt-0.5 text-[10px] font-bold text-slate-400">
                  {bookingPricingSummary.label} · ₹{Number(bookingPricingSummary.basePrice || 0).toFixed(0)}
                  {bookingPricingSummary.suffix}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-slate-400">{isCashDue ? 'Cash at pickup' : isAdvanceUnverified ? 'Paid by QR, not verified yet' : 'Paid'}</p>
                <p className={`text-[15px] font-black ${isAdvanceUnverified ? 'text-amber-700' : 'text-emerald-600'}`}>₹{deposit}</p>
                {paymentMethodLabel ? (
                  <p className="text-[10px] font-bold text-slate-400 mt-0.5">{paymentMethodLabel}</p>
                ) : null}
              </div>
            </div>
          </div>
        </motion.div>

        {requestStatus === 'confirmed' ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-[20px] border border-white/80 bg-white/90 shadow-[0_4px_14px_rgba(15,23,42,0.05)] px-5 py-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-[9px] bg-orange-50 flex items-center justify-center">
              <Camera size={13} className="text-orange-500" strokeWidth={2.5} />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500/80">
              Condition Photo at Pickup
            </p>
          </div>
          <p className="text-[12px] font-bold text-slate-400">
            Capture the vehicle condition before you ride. This protects you during return inspection.
          </p>
          {conditionPhoto ? (
            <div className="relative rounded-[14px] overflow-hidden">
              <img src={URL.createObjectURL(conditionPhoto)} alt="condition" className="w-full h-40 object-cover" />
              <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                <CheckCircle2 size={28} className="text-white" strokeWidth={2} />
              </div>
            </div>
          ) : (
            <button
              onClick={() => inputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-[14px] border-2 border-dashed border-slate-200 text-[12px] font-black text-slate-500 active:bg-slate-50 transition-all"
            >
              <Upload size={14} strokeWidth={2.5} /> Upload Condition Photo
            </button>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => setConditionPhoto(e.target.files?.[0])}
          />
        </motion.div>
        ) : null}

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex items-start gap-3 rounded-[16px] border border-white/80 bg-white/90 px-4 py-3.5 shadow-[0_4px_14px_rgba(15,23,42,0.04)]"
        >
          <div className="w-8 h-8 rounded-[10px] bg-emerald-50 flex items-center justify-center shrink-0">
            <CheckCircle2 size={15} className="text-emerald-500" strokeWidth={2} />
          </div>
          <p className="text-[12px] font-bold text-slate-500 leading-relaxed">
            {requestStatus === 'cancelled'
              ? isCashDue
                ? 'You have not paid anything for this booking.'
                : isAdvanceUnverified
                ? 'Your UPI payment was not verified. If money left your account, contact support with the transaction ID.'
                : deposit > 0
                ? `You paid ₹${deposit}. Contact support about your refund.`
                : 'You have not paid anything for this booking.'
              : isCashDue
                ? `Pay ₹${totalCost} in cash when you collect the vehicle.`
                : isAdvanceUnverified
                ? `The admin will check your UPI payment of ₹${deposit} before approving.`
                : deposit > 0
                ? `Your payment of ₹${deposit} has been received.${Number(totalCost || 0) > deposit ? ' The rest is paid at pickup.' : ''}`
                : 'You have not paid anything yet. The rent is paid at pickup.'}
          </p>
        </motion.div>
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg px-5 pb-6 pt-3 bg-gradient-to-t from-[#EEF2F7] via-[#F3F4F6]/95 to-transparent pointer-events-none z-30">
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={() => navigate(routePrefix || '/user')}
          className="pointer-events-auto w-full bg-[#168044] py-4 rounded-[18px] text-[15px] font-bold text-white shadow-[0_8px_24px_rgba(15,23,42,0.18)] flex items-center justify-center gap-2"
        >
          <Home size={16} strokeWidth={2} /> Go to home
        </motion.button>
      </div>
    </div>
  );
};

export default RentalConfirmed;
