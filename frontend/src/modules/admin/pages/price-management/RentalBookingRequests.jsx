import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Eye,
  Loader2,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  User2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { adminService } from '../../services/adminService';
import RentalOvertimeSettings from './RentalOvertimeSettings';
import { formatOvertimeRate, formatTimer, getRentalTimer } from '../../../../shared/utils/rentalTimer';

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition-all focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100/60';

const statusClasses = {
  pending: 'bg-amber-50 text-amber-700 border-amber-100',
  confirmed: 'bg-sky-50 text-sky-700 border-sky-100',
  assigned: 'bg-violet-50 text-violet-700 border-violet-100',
  end_requested: 'bg-orange-50 text-orange-700 border-orange-100',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-100',
};

const paymentStatusClasses = {
  pending: 'bg-amber-50 text-amber-700 border-amber-100',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  not_required: 'bg-slate-100 text-slate-600 border-slate-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-100',
};

const formatDateTime = (value) => {
  const parsed = value ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return 'Not set';
  return parsed.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const formatAmount = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

// Booking times are only real once the rental has started.
const getStartLabel = (item, value, waitingLabel = 'On approval') =>
  item?.status === 'pending' ? waitingLabel : formatDateTime(value);

const needsDecision = (item) => ['pending', 'end_requested'].includes(item?.status);

const statusLabels = {
  pending: 'Waiting for approval',
  confirmed: 'Approved',
  assigned: 'Rental running',
  end_requested: 'End ride requested',
  completed: 'Completed',
  cancelled: 'Rejected or cancelled',
};

const paymentLabels = {
  pending: 'Payment not verified',
  paid: 'Paid',
  not_required: 'Pay at pickup',
  failed: 'Payment failed',
};

const getPaymentLabel = (item) =>
  item.payment?.provider === 'cash' && item.paymentStatus === 'pending'
    ? 'Cash due at pickup'
    : paymentLabels[item.paymentStatus] || item.paymentStatus;

const toRentalRequestList = (response) => {
  const candidates = [
    response?.data?.data?.results,
    response?.data?.results,
    response?.results,
    response?.data?.data,
    response?.data,
  ];

  const firstArray = candidates.find((candidate) => Array.isArray(candidate));
  return Array.isArray(firstArray) ? firstArray : [];
};

const RentalBookingRequests = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    let mounted = true;
    let lastCounts = null;

    const load = async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const response = await adminService.getRentalBookingRequests();
        const results = toRentalRequestList(response);
        if (mounted) {
          setItems(results);
          const count = (status) => results.filter((item) => item?.status === status).length;
          lastCounts = [count('pending'), count('assigned'), count('end_requested')].join();
        }
      } catch (error) {
        if (mounted) toast.error(error?.message || 'Could not load rental requests.');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();

    // Reload only when the number of waiting, running or ending rentals changes.
    const intervalId = window.setInterval(async () => {
      try {
        const response = await adminService.getPendingRentalBookingCount();
        const counts = response?.data?.data || response?.data || response || {};
        const latest = [counts.pending, counts.running, counts.endRequested].join();
        if (mounted && lastCounts !== null && latest !== lastCounts) load(true);
      } catch {
        // Try again on the next tick.
      }
    }, 15000);

    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [itemsPerPage, searchTerm]);

  const safeItems = useMemo(() => (Array.isArray(items) ? items : []), [items]);
  const hasRunningTimer = safeItems.some((item) => item?.status === 'assigned' && getRentalTimer(item));

  useEffect(() => {
    if (!hasRunningTimer) return undefined;
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [hasRunningTimer]);

  const pendingCount = useMemo(() => safeItems.filter((item) => item?.status === 'pending').length, [safeItems]);
  const endRequestCount = useMemo(() => safeItems.filter((item) => item?.status === 'end_requested').length, [safeItems]);
  const paidCount = useMemo(() => safeItems.filter((item) => item?.paymentStatus === 'paid').length, [safeItems]);

  const filteredItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    // Requests that wait for the admin come first; the rest keep their order.
    const ordered = [...safeItems].sort((a, b) => Number(needsDecision(b)) - Number(needsDecision(a)));
    if (!query) return ordered;

    return ordered.filter((item) =>
      [
        item?.bookingReference,
        item?.vehicleName,
        item?.vehicleCategory,
        item?.selectedPackage?.label,
        item?.userId?.name,
        item?.contactName,
        item?.userId?.phone,
        item?.contactPhone,
        item?.serviceLocation?.name,
        item?.status,
        item?.paymentStatus,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [safeItems, searchTerm]);

  const totalEntries = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / itemsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage;
    return filteredItems.slice(start, start + itemsPerPage);
  }, [filteredItems, itemsPerPage, safePage]);
  const showingFrom = totalEntries === 0 ? 0 : (safePage - 1) * itemsPerPage + 1;
  const showingTo = totalEntries === 0 ? 0 : showingFrom + paginatedItems.length - 1;

  const selectedRequest = useMemo(
    () => safeItems.find((item) => String(item?.id || item?._id) === String(selectedId)) || null,
    [safeItems, selectedId],
  );

  const updateLocal = (id, patch) => {
    setItems((current) =>
      (Array.isArray(current) ? current : []).map((item) =>
        String(item?.id || item?._id) === String(id) ? { ...item, ...patch } : item,
      ),
    );
  };

  const openRequest = (id) => {
    setSelectedId(id);
    setRejecting(false);
    setRejectReason('');
  };

  const applyUpdate = async (payload, successMessage) => {
    if (!selectedRequest) return;

    const id = String(selectedRequest.id || selectedRequest._id);
    setSavingId(id);
    try {
      const updated = await adminService.updateRentalBookingRequest(id, {
        adminNote: selectedRequest.adminNote || '',
        ...payload,
      });
      updateLocal(id, updated?.data?.data || updated?.data || updated);
      setRejecting(false);
      setRejectReason('');
      toast.success(successMessage);
      window.dispatchEvent(new Event('rental-requests-updated'));
    } catch (error) {
      toast.error(error?.message || 'Could not update rental request.');
    } finally {
      setSavingId('');
    }
  };

  const rejectRequest = () => {
    if (!rejectReason.trim()) {
      toast.error('Write a reason for the customer');
      return;
    }
    applyUpdate({ status: 'cancelled', cancelReason: rejectReason.trim() }, 'Request rejected');
  };

  const isSaving = Boolean(savingId);
  const needsUpiCheck =
    selectedRequest?.payment?.provider === 'upi_qr' && selectedRequest?.paymentStatus === 'pending';
  const needsCash =
    selectedRequest?.payment?.provider === 'cash' && selectedRequest?.paymentStatus === 'pending';
  const cashConfirmation = needsCash ? { paymentReceived: true } : {};
  const selectedTimer = selectedRequest ? getRentalTimer(selectedRequest, now) : null;
  const amountReceived = selectedRequest?.paymentStatus === 'paid' ? Number(selectedRequest.payment?.amount || selectedRequest.payableNow || 0) : 0;
  const showTimer = selectedTimer && ['assigned', 'end_requested', 'completed'].includes(selectedRequest.status);

  return (
    <div className="min-h-screen bg-[#f6f7fb] p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rental Requests</h1>
          <p className="mt-1 text-sm text-slate-500">
            Approve new bookings, and complete a rental when the customer ends the ride.
          </p>
        </div>
        <div className="flex gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">New bookings</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{pendingCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">End ride requests</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{endRequestCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Paid</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{paidCount}</p>
          </div>
        </div>
      </div>

      <RentalOvertimeSettings />

      <div className="rounded-[28px] border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search by booking ref, customer, vehicle, status"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm font-semibold text-slate-700 outline-none transition focus:border-slate-300 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-3 text-sm font-semibold text-slate-500">
            <span>Rows per page</span>
            <select
              value={itemsPerPage}
              onChange={(event) => setItemsPerPage(Math.max(1, Number(event.target.value) || 10))}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 outline-none"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={30}>30</option>
            </select>
          </div>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex min-h-[280px] items-center justify-center">
              <Loader2 className="animate-spin text-slate-400" size={30} />
            </div>
          ) : paginatedItems.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50/60 px-8 py-14 text-center">
              <h3 className="text-lg font-black text-slate-900">No Rental Requests</h3>
              <p className="mt-2 text-sm font-medium text-slate-500">
                No requests match the current search or no booking has been created yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[940px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-left">
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400">Booking Ref</th>
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400">Customer</th>
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400">Vehicle</th>
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400">Start</th>
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400">Location</th>
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400">Payment</th>
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400">Status</th>
                    <th className="px-3 py-3 text-[11px] font-black uppercase tracking-widest text-slate-400 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((item) => {
                    const id = String(item.id || item._id);
                    const timer = ['assigned', 'end_requested'].includes(item.status) ? getRentalTimer(item, now) : null;
                    return (
                      <tr key={id} className="border-b border-slate-50 last:border-0">
                        <td className="px-3 py-4">
                          <p className="text-sm font-black text-slate-900">{item.bookingReference || 'Not generated'}</p>
                          <p className="mt-1 text-xs font-semibold text-slate-400">{formatDateTime(item.createdAt)}</p>
                        </td>
                        <td className="px-3 py-4">
                          <p className="text-sm font-bold text-slate-800">{item.userId?.name || item.contactName || 'Unknown user'}</p>
                          <p className="mt-1 text-xs font-semibold text-slate-400">{item.userId?.phone || item.contactPhone || 'No phone'}</p>
                        </td>
                        <td className="px-3 py-4">
                          <p className="text-sm font-bold text-slate-800">{item.vehicleName || 'Rental vehicle'}</p>
                          <p className="mt-1 text-xs font-semibold text-slate-400">{item.selectedPackage?.label || item.vehicleCategory || 'Rental'}</p>
                        </td>
                        <td className="px-3 py-4">
                          <p className="text-sm font-bold text-slate-800">{getStartLabel(item, item.pickupDateTime)}</p>
                          <p className="mt-1 text-xs font-semibold text-slate-400">{Number(item.requestedHours || 0)} hrs</p>
                        </td>
                        <td className="px-3 py-4">
                          <p className="text-sm font-bold text-slate-800">{item.serviceLocation?.name || 'Not selected'}</p>
                          <p className="mt-1 text-xs font-semibold text-slate-400">{item.serviceLocation?.city || item.serviceLocation?.address || '-'}</p>
                        </td>
                        <td className="px-3 py-4">
                          <p className="text-sm font-black text-slate-900">{formatAmount(item.payableNow)}</p>
                          <p className="mt-1 text-xs font-semibold text-slate-400">{item.paymentMethodLabel || item.paymentMethod || 'Pending method'}</p>
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex flex-col gap-2">
                            <span className={`inline-flex w-fit rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wide ${statusClasses[item.status] || statusClasses.pending}`}>
                              {statusLabels[item.status] || item.status}
                            </span>
                            <span className={`inline-flex w-fit rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wide ${paymentStatusClasses[item.paymentStatus] || paymentStatusClasses.pending}`}>
                              {getPaymentLabel(item)}
                            </span>
                            {timer ? (
                              <span className={`whitespace-nowrap text-xs font-semibold tabular-nums ${timer.isOvertime ? 'text-rose-700' : 'text-slate-700'}`}>
                                {timer.isOvertime
                                  ? `${formatTimer(timer.elapsedSeconds)} · +${formatAmount(timer.extraCharge)}`
                                  : formatTimer(timer.elapsedSeconds)}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => openRequest(id)}
                              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition ${needsDecision(item) ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                            >
                              <Eye size={15} />
                              {needsDecision(item) ? 'Review' : 'View details'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 border-t border-slate-100 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm font-semibold text-slate-500">
            Showing {showingFrom} to {showingTo} of {totalEntries} requests
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={safePage === 1}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Prev
            </button>
            <span className="text-sm font-black text-slate-800">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={safePage === totalPages}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {selectedRequest ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <div className="relative max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">Rental Request Details</p>
                <h2 className="mt-1 text-2xl font-black text-slate-900">{selectedRequest.bookingReference || 'Rental booking'}</h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">
                  {selectedRequest.vehicleName || 'Rental vehicle'} · {selectedRequest.selectedPackage?.label || selectedRequest.vehicleCategory || 'Rental'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId('')}
                className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[calc(92vh-88px)] overflow-y-auto px-6 py-6">
              <div className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
                <div className="space-y-6">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl bg-slate-50 px-4 py-4">
                      <div className="flex items-center gap-2 text-slate-500">
                        <User2 size={15} />
                        <span className="text-xs font-bold uppercase tracking-wide">Customer</span>
                      </div>
                      <p className="mt-3 text-sm font-black text-slate-900">{selectedRequest.userId?.name || selectedRequest.contactName || 'Unknown user'}</p>
                      <p className="mt-1 text-sm font-semibold text-slate-500">{selectedRequest.userId?.email || selectedRequest.contactEmail || 'No email'}</p>
                      <p className="mt-1 text-sm font-semibold text-slate-500">{selectedRequest.userId?.phone || selectedRequest.contactPhone || 'No phone'}</p>
                    </div>

                    <div className="rounded-2xl bg-slate-50 px-4 py-4">
                      <div className="flex items-center gap-2 text-slate-500">
                        <CreditCard size={15} />
                        <span className="text-xs font-bold uppercase tracking-wide">Payment</span>
                      </div>
                      <p className="mt-3 text-sm font-black text-slate-900">{selectedRequest.paymentMethodLabel || selectedRequest.paymentMethod || 'Not selected'}</p>
                      <p className="mt-1 text-sm font-semibold text-slate-500">
                        {selectedRequest.advancePaymentLabel || 'Advance booking payment'} · {formatAmount(selectedRequest.payment?.amount || selectedRequest.payableNow)}
                      </p>
                      {selectedRequest.payment?.paymentId ? (
                        <p className="mt-1 break-all text-xs font-semibold text-slate-400">{selectedRequest.payment.provider === 'upi_qr' ? 'UTR' : 'Payment ID'}: {selectedRequest.payment.paymentId}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-slate-200 bg-white p-5">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Trip Snapshot</p>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl bg-slate-50 px-4 py-4">
                        <div className="flex items-center gap-2 text-slate-500">
                          <CalendarDays size={15} />
                          <span className="text-xs font-bold uppercase tracking-wide">Start</span>
                        </div>
                        <p className="mt-3 text-sm font-black text-slate-900">{getStartLabel(selectedRequest, selectedRequest.pickupDateTime)}</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 px-4 py-4">
                        <div className="flex items-center gap-2 text-slate-500">
                          <Clock3 size={15} />
                          <span className="text-xs font-bold uppercase tracking-wide">Booked time ends</span>
                        </div>
                        <p className="mt-3 text-sm font-black text-slate-900">{getStartLabel(selectedRequest, selectedRequest.returnDateTime, `${Number(selectedRequest.requestedHours || 0)} hours after approval`)}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-400">{Number(selectedRequest.requestedHours || 0)} hours requested</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 px-4 py-4 md:col-span-2">
                        <div className="flex items-center gap-2 text-slate-500">
                          <MapPin size={15} />
                          <span className="text-xs font-bold uppercase tracking-wide">Service Location</span>
                        </div>
                        <p className="mt-3 text-sm font-black text-slate-900">{selectedRequest.serviceLocation?.name || 'Not selected'}</p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">
                          {selectedRequest.serviceLocation?.address || selectedRequest.serviceLocation?.city || 'No address added'}
                        </p>
                        {selectedRequest.serviceLocation?.distanceKm !== null && selectedRequest.serviceLocation?.distanceKm !== undefined ? (
                          <p className="mt-1 text-xs font-semibold text-slate-400">
                            Approx. {Number(selectedRequest.serviceLocation.distanceKm).toFixed(1)} km from rider
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-slate-200 bg-white p-5">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Customer documents</p>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      {[
                        ['Driving license', selectedRequest.kycDocuments?.drivingLicense?.imageUrl],
                        ['Aadhaar card', selectedRequest.kycDocuments?.aadhaarCard?.imageUrl],
                      ].map(([label, url]) => (
                        <div key={label} className="rounded-2xl bg-slate-50 p-4">
                          <p className="text-sm font-semibold text-slate-900">{label}</p>
                          {url ? (
                            <a href={url} target="_blank" rel="noreferrer" className="mt-3 block">
                              <img src={url} alt={label} className="h-36 w-full rounded-xl border border-slate-200 bg-white object-contain" />
                              <span className="mt-2 block text-xs font-semibold text-indigo-700">Open full size</span>
                            </a>
                          ) : (
                            <p className="mt-3 text-sm text-rose-600">Not uploaded</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-slate-200 bg-white p-5">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Booking Summary</p>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl bg-slate-50 px-4 py-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Vehicle</p>
                        <p className="mt-3 text-sm font-black text-slate-900">{selectedRequest.vehicleName || 'Rental vehicle'}</p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">{selectedRequest.vehicleCategory || 'Rental'}</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 px-4 py-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Package</p>
                        <p className="mt-3 text-sm font-black text-slate-900">{selectedRequest.selectedPackage?.label || 'Standard rental'}</p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">
                          {formatAmount(selectedRequest.selectedPackage?.price)} · {Number(selectedRequest.selectedPackage?.durationHours || 0)} hours
                        </p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 px-4 py-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">To pay first</p>
                        <p className="mt-3 text-lg font-black text-slate-900">{formatAmount(selectedRequest.payableNow)}</p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 px-4 py-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Rental Total</p>
                        <p className="mt-3 text-lg font-black text-slate-900">{formatAmount(selectedRequest.totalCost)}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="rounded-[24px] border border-slate-200 bg-slate-50/70 p-5">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Decision</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusClasses[selectedRequest.status] || statusClasses.pending}`}>
                        {statusLabels[selectedRequest.status] || selectedRequest.status}
                      </span>
                      <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${paymentStatusClasses[selectedRequest.paymentStatus] || paymentStatusClasses.pending}`}>
                        {getPaymentLabel(selectedRequest)}
                      </span>
                    </div>

                    {showTimer ? (
                      <div className={`mt-4 rounded-xl px-4 py-4 ${selectedTimer.isOvertime ? 'bg-rose-50' : 'bg-[#EEF7F1]'}`}>
                        {selectedRequest.status === 'completed' ? null : (
                          <>
                            <p className="text-sm text-slate-700">
                              {selectedTimer.isStopped ? 'Rental time, timer stopped' : 'Rental time'}
                            </p>
                            <p className={`mt-0.5 text-3xl font-bold tabular-nums ${selectedTimer.isOvertime ? 'text-rose-700' : 'text-[#0C5A31]'}`}>
                              {formatTimer(selectedTimer.elapsedSeconds)}
                            </p>
                            <p className="mt-0.5 text-sm text-slate-700">
                              {selectedTimer.isOvertime
                                ? `Extra time ${formatTimer(selectedTimer.overtimeSeconds)}`
                                : `Booked for ${formatTimer(selectedTimer.bookedSeconds)}`}
                            </p>
                          </>
                        )}
                        <dl className="mt-3 space-y-1.5 text-sm text-slate-700">
                          <div className="flex justify-between gap-3">
                            <dt>Booked time</dt>
                            <dd className="font-semibold text-slate-900">{formatAmount(selectedTimer.bookedCharge)}</dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt>Extra time</dt>
                            <dd className="font-semibold text-slate-900">
                              {formatAmount(Math.max(0, selectedTimer.totalCharge - selectedTimer.bookedCharge))}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5">
                            <dt className="font-semibold text-slate-900">Total</dt>
                            <dd className="font-semibold text-slate-900">{formatAmount(selectedTimer.totalCharge)}</dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt>Already received</dt>
                            <dd className="font-semibold text-slate-900">{formatAmount(amountReceived)}</dd>
                          </div>
                          {selectedRequest.status !== 'completed' ? (
                            <div className="flex justify-between gap-3">
                              <dt className="font-semibold text-slate-900">Left to collect</dt>
                              <dd className="font-semibold text-slate-900">
                                {formatAmount(Math.max(0, selectedTimer.totalCharge - amountReceived))}
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                        <p className="mt-2 text-xs text-slate-600">Extra time: {formatOvertimeRate(selectedRequest.overtime)}</p>
                      </div>
                    ) : null}

                    {selectedRequest.status === 'cancelled' && selectedRequest.cancelReason ? (
                      <p className="mt-3 text-sm text-slate-600">Reason: {selectedRequest.cancelReason}</p>
                    ) : null}

                    {rejecting ? (
                      <div className="mt-4 space-y-3">
                        <label className="block text-sm font-semibold text-slate-900" htmlFor="reject-reason">
                          Reason for the customer
                        </label>
                        <textarea
                          id="reject-reason"
                          rows="3"
                          value={rejectReason}
                          onChange={(event) => setRejectReason(event.target.value)}
                          className={inputClass}
                          placeholder="For example: the license photo is not readable"
                        />
                        {selectedRequest.paymentStatus === 'paid' ? (
                          <p className="text-sm text-amber-800">
                            The customer has paid {formatAmount(selectedRequest.payment?.amount)}. Rejecting does not refund it automatically.
                          </p>
                        ) : null}
                        <button
                          type="button"
                          onClick={rejectRequest}
                          disabled={isSaving}
                          className="w-full rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                        >
                          {selectedRequest.status === 'pending' ? 'Reject request' : 'Cancel booking'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejecting(false)}
                          className="w-full rounded-xl px-4 py-2 text-sm font-semibold text-slate-600"
                        >
                          Go back
                        </button>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {needsCash && selectedRequest.status !== 'cancelled' ? (
                          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                            {['pending', 'confirmed'].includes(selectedRequest.status)
                              ? `The customer will pay ${formatAmount(selectedRequest.payment?.amount)} in cash at pickup.`
                              : `The cash payment of ${formatAmount(selectedRequest.payment?.amount)} is not marked as received.`}
                          </p>
                        ) : null}
                        {selectedRequest.status === 'pending' && needsUpiCheck ? (
                          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                            Check your bank or UPI app for {formatAmount(selectedRequest.payment?.amount)} with UTR{' '}
                            <span className="font-semibold">{selectedRequest.payment?.paymentId}</span>. Approve only if you received it.
                          </p>
                        ) : null}
                        {selectedRequest.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={() =>
                              applyUpdate(
                                { status: 'confirmed', ...(needsUpiCheck ? { paymentReceived: true } : {}) },
                                'Approved, timer started',
                              )
                            }
                            disabled={isSaving}
                            className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                          >
                            {isSaving ? 'Saving...' : needsUpiCheck ? 'Payment received, approve' : 'Approve booking'}
                          </button>
                        ) : null}
                        {selectedRequest.status === 'pending' ? (
                          <p className="text-sm text-slate-600">
                            The {selectedRequest.requestedHours}-hour timer starts as soon as you approve.
                          </p>
                        ) : null}
                        {selectedRequest.status === 'confirmed' ? (
                          <>
                            <p className="text-sm text-slate-600">
                              This booking was approved earlier. Press this to start its {selectedRequest.requestedHours}-hour timer.
                            </p>
                            <button
                              type="button"
                              onClick={() => applyUpdate({ assignedVehicleId: selectedRequest.vehicleTypeId?.id }, 'Timer started')}
                              disabled={isSaving || !selectedRequest.vehicleTypeId?.id}
                              className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                            >
                              {isSaving ? 'Saving...' : 'Start timer'}
                            </button>
                          </>
                        ) : null}
                        {needsCash && ['assigned', 'end_requested'].includes(selectedRequest.status) ? (
                          <button
                            type="button"
                            onClick={() => applyUpdate(cashConfirmation, 'Cash marked as received')}
                            disabled={isSaving}
                            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                          >
                            Cash received
                          </button>
                        ) : null}
                        {selectedRequest.status === 'assigned' ? (
                          <p className="text-sm text-slate-600">
                            When the customer ends the ride, the request comes here for you to complete.
                          </p>
                        ) : null}
                        {selectedRequest.status === 'end_requested' ? (
                          <p className="text-sm text-slate-600">
                            The customer ended the ride. Check the vehicle, collect the balance, then complete the rental.
                          </p>
                        ) : null}
                        {['assigned', 'end_requested'].includes(selectedRequest.status) ? (
                          <button
                            type="button"
                            onClick={() => applyUpdate({ status: 'completed', ...cashConfirmation }, 'Rental completed')}
                            disabled={isSaving}
                            className={`w-full rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-60 ${
                              selectedRequest.status === 'end_requested'
                                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {isSaving
                              ? 'Saving...'
                              : selectedRequest.status === 'assigned'
                                ? needsCash ? 'Cash received, complete without request' : 'Complete without request'
                                : needsCash ? 'Cash received, complete rental' : 'Complete rental'}
                          </button>
                        ) : null}
                        {selectedRequest.status === 'end_requested' ? (
                          <button
                            type="button"
                            onClick={() => applyUpdate({ status: 'assigned' }, 'Rental continues, timer is running again')}
                            disabled={isSaving}
                            className="w-full rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                          >
                            Vehicle not returned, continue rental
                          </button>
                        ) : null}
                        {['pending', 'confirmed'].includes(selectedRequest.status) ? (
                          <button
                            type="button"
                            onClick={() => setRejecting(true)}
                            disabled={isSaving}
                            className="w-full rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                          >
                            {selectedRequest.status === 'pending' ? 'Reject' : 'Cancel booking'}
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>

                  <div className="rounded-[24px] border border-slate-200 bg-slate-50/70 p-5">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Admin Notes</p>
                    <textarea
                      rows="4"
                      value={selectedRequest.adminNote || ''}
                      onChange={(event) => updateLocal(selectedRequest.id || selectedRequest._id, { adminNote: event.target.value })}
                      className={`${inputClass} mt-4`}
                      placeholder="Add internal handling notes for this rental request"
                    />
                    <button
                      type="button"
                      onClick={() => applyUpdate({}, 'Note saved')}
                      disabled={isSaving}
                      className="mt-4 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      Save note
                    </button>
                  </div>

                  <div className="rounded-[24px] border border-slate-200 bg-slate-50/70 p-5">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Quick Meta</p>
                    <div className="mt-4 space-y-3 text-sm font-semibold text-slate-500">
                      <div className="flex items-center gap-2">
                        <Phone size={14} className="text-slate-400" />
                        <span>{selectedRequest.userId?.phone || selectedRequest.contactPhone || 'No phone'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <ShieldCheck size={14} className="text-slate-400" />
                        <span>{selectedRequest.kycCompleted ? 'KYC submitted in booking flow' : 'KYC not confirmed'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <CalendarDays size={14} className="text-slate-400" />
                        <span>Created: {formatDateTime(selectedRequest.createdAt)}</span>
                      </div>
                      {selectedRequest.reviewedAt ? (
                        <div className="flex items-center gap-2">
                          <Clock3 size={14} className="text-slate-400" />
                          <span>Reviewed: {formatDateTime(selectedRequest.reviewedAt)}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default RentalBookingRequests;
