
import 'dotenv/config';
import * as store from './store.js';
import { analyzeFailure } from './gemini.js';

const num = (v, d) =>
  Number.isFinite(Number(v)) && v !== '' && v != null
    ? Number(v)
    : d;

const maxAttempts = () => num(process.env.MAX_ATTEMPTS, 3);
const maxAuto = () => num(process.env.MAX_AUTO_AMOUNT_INR, 5000);

export function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Deterministic safety rules always override an AI recommendation.
export function applyGuardrails(payment, analysis) {
  let action = analysis.action;
  let requiresApproval = false;
  let guardrail = null;

  const attempts = payment.attempts || 0;
  const errorText = [
    payment.error_reason || '',
    payment.error_description || '',
    payment.error_code || ''
  ].join(' ');

  if (attempts >= maxAttempts()) {
    action = 'STOP';
    guardrail = 'Recovery attempt limit reached';
  } else if (/cancel/i.test(errorText)) {
    action = 'STOP';
    guardrail = 'Payment was cancelled';
  } else if (/fraud|stolen|suspect|risk/i.test(errorText)) {
    action = 'ESCALATE';
    guardrail = 'Potential risk signal requires human review';
  }

  if (!['SEND_PAYMENT_LINK', 'ESCALATE', 'STOP'].includes(action)) {
    action = 'ESCALATE';
    guardrail = 'Unrecognised AI recommendation';
  }

  // This prototype never sends payment links.
  // A human must review every recovery recommendation.
  if (action === 'SEND_PAYMENT_LINK') {
    requiresApproval = true;

    if (payment.amount_inr > maxAuto()) {
      guardrail = `Amount above ₹${maxAuto()}: human review required`;
    }

    if (Number(analysis.confidence) < 70) {
      guardrail = 'Low AI confidence: human review required';
    }
  }

  return { action, requiresApproval, guardrail };
}

export async function processPayment(id) {
  const payment = store.getPayment(id);

  if (!payment) {
    throw fail('Payment not found', 404);
  }

  let analysis;

  try {
    // AI analysis remains connected through the Gemini adapter.
    analysis = await analyzeFailure(payment);
  } catch (error) {
    analysis = {
      diagnosis: 'AI analysis unavailable',
      customer_fixable: false,
      action: 'ESCALATE',
      confidence: 0,
      reasoning: `AI analysis could not be completed: ${error.message}`,
      customer_message: '',
      ai_error: true
    };
  }

  const result = applyGuardrails(payment, analysis);

  const status =
    result.action === 'STOP'
      ? 'STOPPED'
      : result.action === 'ESCALATE'
        ? 'ESCALATED'
        : 'AWAITING_APPROVAL';

  store.upsertPayment({
    id,
    analysis: {
      ...analysis,
      final_action: result.action,
      guardrail: result.guardrail
    },
    requires_approval: result.requiresApproval,
    status
  });

  store.audit({
    payment_id: id,
    type: 'analysis',
    model_action: analysis.action,
    final_action: result.action,
    guardrail: result.guardrail,
    confidence: analysis.confidence,
    diagnosis: analysis.diagnosis,
    reasoning: analysis.reasoning
  });

  // No automatic execution or payment-link creation.
  return store.getPayment(id);
}

// Kept for compatibility with the existing server routes.
// Actual payment recovery is disabled in this prototype.
export async function executeRecovery(id) {
  const payment = store.getPayment(id);

  if (!payment) {
    throw fail('Payment not found', 404);
  }

  throw fail(
    'Payment-link creation is disabled in the local prototype. This is a recommendation-only workflow.',
    403
  );
}

export function rejectPayment(id, note = '') {
  const payment = store.getPayment(id);

  if (!payment) {
    throw fail('Payment not found', 404);
  }

  const updated = store.upsertPayment({
    id,
    status: 'STOPPED',
    stop_note: note || 'Stopped by a person'
  });

  store.audit({
    payment_id: id,
    type: 'stopped_by_human',
    note
  });

  return updated;
}

// No payment links are created or tracked in this prototype.
export function applyLinkUpdate() {
  return null;
}
