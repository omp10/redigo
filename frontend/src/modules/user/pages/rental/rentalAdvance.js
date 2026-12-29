// Mirrors the advance calculation on the server, so the amount shown is the amount booked.
export const getRentalAdvance = (vehicle, totalCost) => {
  const advance = vehicle?.advancePayment || {};
  if (!advance.enabled) return 0;

  const total = Math.max(0, Number(totalCost || 0));
  const amount = Math.max(0, Number(advance.amount || 0));
  const mode = String(advance.paymentMode || 'percentage').trim().toLowerCase();
  const payable = mode === 'full' ? total : mode === 'fixed' ? Math.min(total, amount) : (total * amount) / 100;

  return Math.round((payable + Number.EPSILON) * 100) / 100;
};

// Cash promised for pickup is not paid until the admin confirms receiving it.
export const getAdvancePaid = (ride = {}) =>
  ride.payment?.provider === 'cash' && ride.paymentStatus !== 'paid'
    ? 0
    : Number(ride.advancePaid || ride.payableNow || 0);
