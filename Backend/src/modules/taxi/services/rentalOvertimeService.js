import { ApiError } from '../../../utils/ApiError.js';
import { AdminBusinessSetting } from '../admin/models/AdminBusinessSetting.js';

// After the booked time ends, `amount` rupees are added every `minutes` minutes.
const DEFAULT_RENTAL_OVERTIME = { amount: 1, minutes: 1 };

const roundMoney = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

export const getRentalOvertimeSettings = async () => {
  const setting = await AdminBusinessSetting.findOne({ scope: 'default' }).select('rental_overtime').lean();
  const saved = setting?.rental_overtime || {};

  return {
    amount: Number.isFinite(saved.amount) ? saved.amount : DEFAULT_RENTAL_OVERTIME.amount,
    minutes: Number.isInteger(saved.minutes) && saved.minutes > 0 ? saved.minutes : DEFAULT_RENTAL_OVERTIME.minutes,
  };
};

export const updateRentalOvertimeSettings = async (payload = {}) => {
  const amount = payload.amount === '' || payload.amount === null ? NaN : Number(payload.amount);
  const minutes = Number(payload.minutes);

  if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
    throw new ApiError(400, 'Enter a valid extra charge');
  }
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    throw new ApiError(400, 'Minutes must be a whole number from 1 to 1440');
  }

  await AdminBusinessSetting.updateOne(
    { scope: 'default' },
    { $set: { rental_overtime: { amount: roundMoney(amount), minutes } } },
    { upsert: true },
  );

  return getRentalOvertimeSettings();
};

/**
 * Starts the rental timer. The current rate is copied onto the booking, so changing
 * the setting later never changes the price of a rental that is already running.
 */
export const startRentalTimer = async (booking) => {
  const startedAt = new Date();
  booking.assignedAt = startedAt;
  // The rental starts now, so the booking shows its real start and end of the booked time.
  if (Number(booking.requestedHours) > 0) {
    booking.pickupDateTime = startedAt;
    booking.returnDateTime = new Date(startedAt.getTime() + Number(booking.requestedHours) * 3600000);
  }
  booking.overtime = await getRentalOvertimeSettings();
};

export const hasRentalTimer = (item = {}) => Number(item.overtime?.minutes || 0) > 0 && Boolean(item.assignedAt);

export const computeRentalTimerMetrics = (item = {}, endedAt = null, advancePaid = 0) => {
  const startMs = new Date(item.assignedAt).getTime();
  const endMs = endedAt ? new Date(endedAt).getTime() : Date.now();
  const elapsedMs = Math.max(0, endMs - startMs);
  const bookedMs = Math.max(0, Number(item.requestedHours || 0)) * 3600000;
  const overtimeMs = Math.max(0, elapsedMs - bookedMs);
  const { amount, minutes } = item.overtime;
  const overtimeCharge = roundMoney(Math.floor(overtimeMs / (minutes * 60000)) * Number(amount || 0));
  const basePrice = roundMoney(item.totalCost);
  const currentCharge = roundMoney(basePrice + overtimeCharge);
  const includedHours = Number(item.requestedHours || 0);

  return {
    hourlyRate: includedHours > 0 ? roundMoney(basePrice / includedHours) : 0,
    includedHours,
    basePrice,
    extraHourRate: 0,
    elapsedMinutes: Math.ceil(elapsedMs / 60000),
    elapsedHours: roundMoney(elapsedMs / 3600000),
    overtimeMinutes: Math.floor(overtimeMs / 60000),
    overtimeCharge,
    currentCharge,
    remainingDue: Math.max(0, roundMoney(currentCharge - Number(advancePaid || 0))),
  };
};
