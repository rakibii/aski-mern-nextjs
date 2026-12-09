// An unpaid booking holds the tutor's slot for this long while the student is
// at the payment page; after that the slot is free again (stale bookings are
// also cancelled by the cron in utils/overdueCron.js).
export const PENDING_PAYMENT_HOLD_MINUTES = Number(
  process.env.PENDING_PAYMENT_HOLD_MINUTES || 30
);

export const pendingHoldCutoff = (now = new Date()) =>
  new Date(now.getTime() - PENDING_PAYMENT_HOLD_MINUTES * 60 * 1000);

// Sessions that occupy a slot: scheduled (paid) or completed ones, and unpaid
// bookings made within the hold time.
export const slotTakenFilter = (now = new Date()) => ({
  $or: [
    { status: { $in: ["scheduled", "completed"] } },
    { status: "pending_payment", createdAt: { $gte: pendingHoldCutoff(now) } },
  ],
});
