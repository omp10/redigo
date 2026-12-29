import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { ArrowLeft, ChevronRight, ShieldCheck, Banknote, QrCode } from 'lucide-react';
import { userService } from '../../services/userService';
import { getRentalAdvance } from './rentalAdvance';
import UpiQrPayment from './UpiQrPayment';
import { useRentalOvertimeText } from './useRentalOvertime';

const PAYMENT_METHODS = [
  { id: 'upi_qr', label: 'QR code', icon: QrCode },
  { id: 'cash', label: 'Cash', icon: Banknote },
];

const RENTAL_DEPOSIT_STATE_KEY = 'taxi:rental-deposit-pending';

// The rental is for now. The server moves these times to the moment the admin approves.
const getRentalPeriod = (selectedPackage) => {
  const start = new Date();
  const bookedHours = Number(selectedPackage?.durationHours || 0) || 1;
  return {
    pickupDateTime: start.toISOString(),
    returnDateTime: new Date(start.getTime() + bookedHours * 3600000).toISOString(),
  };
};

const buildRentalBookingPayload = ({
  state,
  vehicle,
  payableNow,
  advancePaymentLabel,
  paymentStatus,
  paymentMethod,
  paymentMethodLabel,
  payment,
  bookingReference,
}) => ({
  bookingReference,
  vehicleTypeId: vehicle.id || vehicle._id,
  ...getRentalPeriod(state.selectedPackage),
  totalCost: Number(state.totalCost || 0),
  payableNow: Number(payableNow || 0),
  advancePaymentLabel,
  paymentStatus,
  paymentMethod,
  paymentMethodLabel,
  payment,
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

const RentalDeposit = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const routePrefix = location.pathname.startsWith('/taxi/user') ? '/taxi/user' : '';
  const routeState = location.state && Object.keys(location.state).length > 0 ? location.state : null;
  const restoredState = useMemo(() => {
    if (routeState) return routeState;

    try {
      const raw = sessionStorage.getItem(RENTAL_DEPOSIT_STATE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, [routeState]);
  const state = routeState || restoredState;
  const [vehicleSnapshot, setVehicleSnapshot] = useState(state.vehicle || null);

  useEffect(() => {
    setVehicleSnapshot(state.vehicle || null);
  }, [state.vehicle]);

  useEffect(() => {
    let mounted = true;

    const refreshVehicle = async () => {
      const vehicleId = state.vehicle?.id;
      if (!vehicleId) return;

      try {
        const response = await userService.getRentalVehicles();
        const results = response?.data?.results || response?.results || [];
        const latestVehicle = results.find(
          (item) => String(item.id || item._id) === String(vehicleId),
        );

        if (mounted && latestVehicle) {
          setVehicleSnapshot((current) => ({
            ...(current || {}),
            ...latestVehicle,
          }));
        }
      } catch {
        // Keep the booking flow usable even if the refresh fails.
      }
    };

    refreshVehicle();

    return () => {
      mounted = false;
    };
  }, [state.vehicle?.id]);

  const { totalCost, selectedPackage, serviceLocation } = state;
  const vehicle = useMemo(() => vehicleSnapshot || {}, [vehicleSnapshot]);
  const advancePayment = vehicle.advancePayment || {};
  const advanceAmount = useMemo(
    () => getRentalAdvance(vehicle, totalCost),
    [totalCost, vehicle],
  );
  // Without an advance, QR code and cash both cover the full rent.
  const hasAdvance = advanceAmount > 0;
  const payableNow = hasAdvance ? advanceAmount : Number(totalCost || 0);
  const advancePaymentLabel = hasAdvance ? advancePayment.label || 'Advance booking payment' : 'Full rent';
  const [bookingReference] = useState(
    () => state.bookingReference || `RNT-${Date.now().toString(36).slice(-6).toUpperCase()}`,
  );
  const [method, setMethod] = useState('upi_qr');
  const overtimeText = useRentalOvertimeText();
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [upiQr, setUpiQr] = useState(null);
  const [upiReference, setUpiReference] = useState('');
  const isQrFlow = method === 'upi_qr';
  const isUpiQrReady = Boolean(upiQr?.enabled);
  const dueNow = isQrFlow ? payableNow : 0;
  const remainingAtPickup = Math.max(0, Number(totalCost || 0) - dueNow);

  const submitBookingRequest = React.useCallback(async ({
    paymentStatus,
    paymentMethod,
    paymentMethodLabel,
    payment,
    bookingReference,
  }) => {
    const response = await userService.createRentalBookingRequest(
      buildRentalBookingPayload({
        state,
        vehicle,
        payableNow,
        advancePaymentLabel,
        paymentStatus,
        paymentMethod,
        paymentMethodLabel,
        payment,
        bookingReference,
      }),
    );

    return response?.data || response || {};
  }, [advancePaymentLabel, payableNow, state, vehicle]);

  useEffect(() => {
    if (!state || Object.keys(state).length === 0) {
      return;
    }

    try {
      sessionStorage.setItem(RENTAL_DEPOSIT_STATE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage failures and keep the flow usable.
    }
  }, [state]);

  useEffect(() => {
    let mounted = true;

    userService
      .getUpiQr()
      .then((response) => {
        if (mounted) setUpiQr(response?.data?.data || response?.data || response || { enabled: false });
      })
      .catch(() => {
        if (mounted) setUpiQr({ enabled: false });
      });

    return () => {
      mounted = false;
    };
  }, []);

  if (!vehicleSnapshot) {
    navigate(`${routePrefix}/rental`);
    return null;
  }

  const handlePay = async () => {
    if (paying) return;

    setPaymentError('');

    if (payableNow <= 0) {
      setPaying(true);
      try {
        const bookingRequest = await submitBookingRequest({
          paymentStatus: 'not_required',
          paymentMethod: '',
          paymentMethodLabel: 'Pay at pickup',
          payment: {
            provider: 'manual',
            status: 'not_required',
            amount: 0,
            currency: 'INR',
          },
          bookingReference,
        });

        sessionStorage.removeItem(RENTAL_DEPOSIT_STATE_KEY);
        navigate(`${routePrefix}/rental/confirmed`, {
          replace: true,
          state: {
            ...state,
            vehicle,
            deposit: payableNow,
            paymentMethod: '',
            paymentStatus: 'not_required',
            bookingReference: bookingRequest.bookingReference || '',
            bookingRequest,
          },
        });
      } catch (error) {
        setPaymentError(error?.message || 'Could not send your request. Please try again.');
        setPaying(false);
      }
      return;
    }

    if (isQrFlow && !isUpiQrReady) return;

    if (isQrFlow && !/^\d{12}$/.test(upiReference)) {
      setPaymentError('Enter the 12-digit UPI transaction ID (UTR) from your UPI app.');
      return;
    }

    setPaying(true);
    try {
      const paymentMethodLabel = PAYMENT_METHODS.find((item) => item.id === method)?.label || '';
      const payment = {
        provider: method,
        status: 'pending',
        amount: payableNow,
        currency: 'INR',
        paymentId: isQrFlow ? upiReference : '',
      };
      const bookingRequest = await submitBookingRequest({
        paymentStatus: 'pending',
        paymentMethod: method,
        paymentMethodLabel,
        payment,
        bookingReference,
      });

      sessionStorage.removeItem(RENTAL_DEPOSIT_STATE_KEY);
      navigate(`${routePrefix}/rental/confirmed`, {
        replace: true,
        state: {
          ...state,
          vehicle,
          deposit: payableNow,
          paymentMethod: method,
          paymentMethodLabel,
          paymentStatus: 'pending',
          payment,
          bookingReference: bookingRequest.bookingReference || bookingReference,
          bookingRequest,
        },
      });
    } catch (error) {
      setPaymentError(error?.message || 'Could not send your request. Please try again.');
      setPaying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#F8FAFC_0%,#F3F4F6_38%,#EEF2F7_100%)] max-w-lg mx-auto font-sans pb-28 relative overflow-hidden">
      <div className="absolute -top-16 right-[-40px] h-44 w-44 rounded-full bg-emerald-100/60 blur-3xl pointer-events-none" />

      <Motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-0 z-30 w-full"
      >
        <div className="bg-white/85 backdrop-blur-2xl px-5 pt-12 pb-5 border-b border-white/40 shadow-[0_8px_32px_rgba(15,23,42,0.06)] relative overflow-hidden">
          {/* Subtle accent gradients */}
          <div className="absolute top-0 right-0 h-32 w-32 rounded-full bg-emerald-400/5 blur-[40px] pointer-events-none" />
          <div className="absolute top-0 left-0 h-24 w-24 rounded-full bg-blue-400/5 blur-[40px] pointer-events-none" />

          <div className="relative flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Motion.button
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => navigate(-1)}
                className="w-10 h-10 rounded-2xl bg-[#168044] flex items-center justify-center shadow-[0_4px_12px_rgba(15,23,42,0.15)] shrink-0 group transition-all"
              >
                <ArrowLeft size={20} className="text-white group-hover:opacity-80 transition-opacity" strokeWidth={2.5} />
              </Motion.button>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-600 leading-none mb-1.5">Step 4 of 4 · Checkout</p>
                <h1 className="text-[22px] font-[900] tracking-tight text-slate-950 leading-none truncate max-w-[200px]">
                  {hasAdvance ? 'Advance payment' : payableNow > 0 ? 'Payment' : 'Send request'}
                </h1>
              </div>
            </div>
          </div>
        </div>
      </Motion.header>

      <div className="px-5 pt-5 space-y-4">
        <Motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-[20px] border border-white/80 bg-white/90 shadow-[0_4px_14px_rgba(15,23,42,0.05)] px-5 py-4 space-y-3"
        >
          <p className="text-[13px] font-semibold text-slate-600">
            Booking Summary
          </p>
          <div className="flex items-center gap-3">
            <img src={vehicle.image} alt={vehicle.name} className="h-14 w-16 object-contain drop-shadow-md shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-bold text-slate-900 leading-tight">{vehicle.name}</p>
              <p className="text-[11px] font-bold text-slate-400 mt-0.5">
                {selectedPackage?.label || state.duration}
              </p>
              {serviceLocation?.name ? (
                <p className="text-[11px] font-bold text-slate-400 mt-0.5">
                  Pickup: {serviceLocation.name}
                </p>
              ) : null}
            </div>
          </div>
          <div className="border-t border-slate-50 pt-3 space-y-1.5">
            <div className="flex justify-between text-[12px] font-bold text-slate-500">
              <span>Rental cost</span>
              <span>₹{totalCost}</span>
            </div>
            {hasAdvance ? (
              <div className="flex justify-between text-[12px] font-bold text-slate-500">
                <span>{advancePaymentLabel}</span>
                <span>₹{payableNow}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-[14px] font-bold text-slate-950 pt-1 border-t border-slate-50">
              <span>Total now</span>
              <span>₹{dueNow}</span>
            </div>
            <p className="text-[10px] font-bold text-slate-400">
              {remainingAtPickup > 0 ? `₹${remainingAtPickup} is paid at pickup.` : 'No rent is left to pay at pickup.'}
            </p>
          </div>
        </Motion.div>

        <Motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex items-start gap-3 rounded-[16px] border border-white/80 bg-white/90 px-4 py-3.5 shadow-[0_4px_14px_rgba(15,23,42,0.04)]"
        >
          <div className="w-8 h-8 rounded-[10px] bg-emerald-50 flex items-center justify-center shrink-0">
            <ShieldCheck size={15} className="text-emerald-500" strokeWidth={2} />
          </div>
          <p className="text-[12px] font-bold text-slate-500 leading-relaxed">
            Your request goes to the admin for approval.
            {dueNow > 0
              ? ` You pay ${hasAdvance ? 'an advance of ' : ''}₹${dueNow} now${remainingAtPickup > 0 ? ' and the rest at pickup' : ''}.`
              : payableNow > 0
                ? ' You pay nothing now. Pay in cash at pickup.'
                : ' You pay nothing now. The rent is paid at pickup.'}
            {' Your rental time starts when the admin approves and runs until you end the ride.'}
            {overtimeText ? ` After ${selectedPackage?.label || 'the booked time'}, ${overtimeText} is added.` : ''}
          </p>
        </Motion.div>

        {payableNow <= 0 && paymentError ? (
          <div role="alert" className="rounded-[14px] border border-rose-100 bg-rose-50 px-4 py-3 text-[13px] font-semibold text-rose-600">
            {paymentError}
          </div>
        ) : null}

        {payableNow > 0 ? (
        <Motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-[20px] border border-white/80 bg-white/90 shadow-[0_4px_14px_rgba(15,23,42,0.05)] px-5 py-4 space-y-3"
        >
          <p className="text-[13px] font-semibold text-slate-600">
            Payment Method
          </p>
          <div className="grid grid-cols-2 gap-2">
            {PAYMENT_METHODS.map(({ id, label, icon }) => (
              <button
                key={id}
                onClick={() => { setMethod(id); setPaymentError(''); }}
                className={`flex flex-col items-center gap-1.5 py-3 rounded-[14px] border transition-all ${
                  method === id
                    ? 'border-[#168044] bg-[#EEF7F1]'
                    : 'border-slate-100 bg-slate-50'
                }`}
              >
                {React.createElement(icon, {
                  size: 18,
                  className: method === id ? 'text-[#168044]' : 'text-slate-400',
                  strokeWidth: 2,
                })}
                <span className={`text-[11px] font-bold ${method === id ? 'text-slate-900' : 'text-slate-400'}`}>
                  {label}
                </span>
              </button>
            ))}
          </div>
          {isQrFlow && upiQr && !isUpiQrReady ? (
            <p className="rounded-[14px] bg-amber-50 px-3.5 py-3 text-[13px] leading-relaxed text-amber-900">
              QR code payment is not available right now. Please choose Cash.
            </p>
          ) : null}
          {isQrFlow && isUpiQrReady ? (
            <UpiQrPayment
              qr={upiQr}
              amount={payableNow}
              reference={upiReference}
              onReferenceChange={(value) => {
                setUpiReference(value);
                setPaymentError('');
              }}
            />
          ) : null}
          {!isQrFlow ? (
            <p className="rounded-[14px] bg-[#EEF7F1] px-3.5 py-3 text-[14px] leading-relaxed text-[#0C5A31]">
              Pay ₹{Number(totalCost || 0).toLocaleString('en-IN')} in cash
              {serviceLocation?.name ? ` at ${serviceLocation.name}` : ''} when you collect the vehicle.
            </p>
          ) : null}
          {paymentError ? (
            <div role="alert" className="rounded-[14px] border border-rose-100 bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-600">
              {paymentError}
            </div>
          ) : null}
        </Motion.div>
        ) : null}
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg px-5 pb-6 pt-3 bg-gradient-to-t from-[#EEF2F7] via-[#F3F4F6]/95 to-transparent pointer-events-none z-30">
        <Motion.button
          whileTap={{ scale: 0.98 }}
          onClick={handlePay}
          disabled={paying || (payableNow > 0 && isQrFlow && !isUpiQrReady)}
          className="pointer-events-auto w-full bg-[#168044] py-4 rounded-[18px] text-[15px] font-bold text-white shadow-[0_8px_24px_rgba(15,23,42,0.18)] flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {paying ? (
            <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : payableNow <= 0 ? (
            'Send for approval'
          ) : isQrFlow ? (
            'I have paid, send request'
          ) : (
            'Send request, pay cash later'
          )}
        </Motion.button>
      </div>
    </div>
  );
};

export default RentalDeposit;
