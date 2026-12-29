
// PayGuard local prototype
// No Razorpay SDK, API credentials, network calls, or real payment actions.

export function errMsg(error) {
  return error?.message || String(error);
}

// Keep this normaliser for converting an authorised payment export
// into PayGuard's internal format.
// Personal customer information is deliberately not stored.
export function normalisePayment(payment) {
  return {
    id: String(payment.id || '').trim(),
    amount_inr: Number(payment.amount_inr ?? payment.amount ?? 0),
    currency: String(payment.currency || 'INR').toUpperCase(),
    method: payment.method || null,
    email: null,
    contact: null,
    error_code: payment.error_code || null,
    error_description: payment.error_description || null,
    error_source: payment.error_source || null,
    error_step: payment.error_step || null,
    error_reason: payment.error_reason || null,
    created_at: Number(payment.created_at || 0)
  };
}

// Provider actions are intentionally disabled in this version.
// These exports remain temporarily so existing imports don't break
// while we update the remaining files.

function disabled() {
  throw new Error(
    'Payment-provider actions are disabled in the local PayGuard prototype.'
  );
}

export async function fetchFailedPayments() {
  return disabled();
}

export async function createTestOrder() {
  return disabled();
}

export async function createRecoveryLink() {
  return disabled();
}

export async function fetchLink() {
  return disabled();
}
