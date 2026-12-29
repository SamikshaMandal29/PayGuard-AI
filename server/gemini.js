import 'dotenv/config';

const ACTIONS = ['SEND_PAYMENT_LINK', 'ESCALATE', 'STOP'];

// Only failure facts are sent to Gemini. No name, email or phone number leaves your server.
export async function analyzeFailure(p) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is missing');
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const ageHours = Math.max(0, Math.round((Date.now() / 1000 - (p.created_at || 0)) / 3600));

  const prompt = `You are the analysis step of a payment-failure recovery tool for an Indian business.
Use ONLY the facts below. Do not invent causes that the fields do not support.

FAILED PAYMENT
- amount_inr: ${p.amount_inr}
- method: ${p.method}
- error_code: ${p.error_code}
- error_reason: ${p.error_reason}
- error_description: ${p.error_description}
- error_source: ${p.error_source}   (who caused it: customer, bank, business, gateway...)
- error_step: ${p.error_step}       (where in the flow it failed)
- recovery_attempts_so_far: ${p.attempts || 0}
- hours_since_failure: ${ageHours}

ACTIONS
- SEND_PAYMENT_LINK: the customer can plausibly succeed if sent a fresh payment link (temporary bank/network problem, authentication timeout, wrong OTP, insufficient balance that may be topped up).
- ESCALATE: unclear, high value, or needs a person to look.
- STOP: do not contact the customer (fraud signals, customer chose to cancel, permanent decline).

Return JSON only, with exactly these keys:
{"diagnosis": "one sentence on the most likely cause, based on the fields",
 "customer_fixable": true or false,
 "action": "SEND_PAYMENT_LINK" or "ESCALATE" or "STOP",
 "confidence": integer 0-100,
 "reasoning": "one sentence on why this action",
 "customer_message": "if action is SEND_PAYMENT_LINK: a polite message of at most 200 characters in simple English telling the customer their payment did not go through and they can complete it with the link; otherwise empty string"}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
      }),
      signal: AbortSignal.timeout(25000)
    }
  );
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);

  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join('');
  const raw = JSON.parse(text.replace(/```json|```/g, '').trim());

  const action = String(raw.action || '').toUpperCase();
  if (!ACTIONS.includes(action)) throw new Error(`Gemini returned an unknown action: ${raw.action}`);
  return {
    diagnosis: String(raw.diagnosis || '').slice(0, 300),
    customer_fixable: !!raw.customer_fixable,
    action,
    confidence: Math.max(0, Math.min(100, Math.round(Number(raw.confidence) || 0))),
    reasoning: String(raw.reasoning || '').slice(0, 300),
    customer_message: String(raw.customer_message || '').slice(0, 240)
  };
}