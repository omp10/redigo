// Client view of the rental timer. It mirrors rentalOvertimeService on the server,
// which always decides the final charge.
export const getRentalTimer = (ride, now = Date.now()) => {
  const minutes = Number(ride?.overtime?.minutes || 0);
  const startedAt = ride?.assignedAt ? new Date(ride.assignedAt).getTime() : NaN;
  if (minutes <= 0 || !Number.isFinite(startedAt)) return null;

  const status = String(ride.status || ride.liveStatus || '').toLowerCase();
  const stoppedAt = ride.completionRequestedAt || ride.completedAt;
  const isStopped = ['end_requested', 'completed'].includes(status);
  const endedAt = isStopped && stoppedAt ? new Date(stoppedAt).getTime() : now;
  const elapsedSeconds = Math.max(0, Math.floor((endedAt - startedAt) / 1000));
  const bookedSeconds = Math.round(Number(ride.requestedHours || 0) * 3600);
  const overtimeSeconds = Math.max(0, elapsedSeconds - bookedSeconds);
  const extraCharge = Math.floor(overtimeSeconds / (minutes * 60)) * Number(ride.overtime.amount || 0);
  const bookedCharge = Number(ride.totalCost || 0);

  return {
    isStopped,
    isOvertime: elapsedSeconds >= bookedSeconds,
    bookedSeconds,
    elapsedSeconds,
    remainingSeconds: Math.max(0, bookedSeconds - elapsedSeconds),
    overtimeSeconds,
    bookedCharge,
    extraCharge,
    totalCharge: isStopped && Number(ride.finalCharge) > 0 ? Number(ride.finalCharge) : bookedCharge + extraCharge,
  };
};

export const formatTimer = (totalSeconds) => {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
};

export const formatOvertimeRate = (overtime) => {
  const amount = `₹${Number(overtime?.amount || 0).toLocaleString('en-IN')}`;
  const minutes = Number(overtime?.minutes || 1);
  return minutes === 1 ? `${amount} every minute` : `${amount} every ${minutes} minutes`;
};
