
// PayGuard AI - session-only local storage.
// All records are cleared when the server process restarts.
// No payment or customer data is written to disk.

let db = {
  payments: {},
  audit: [],
  events: []
};

export function getPayment(id) {
  return db.payments[id] || null;
}

export function upsertPayment(payment) {
  db.payments[payment.id] = {
    ...(db.payments[payment.id] || {}),
    ...payment
  };

  return db.payments[payment.id];
}

export function listPayments() {
  return Object.values(db.payments).sort(
    (a, b) => (b.created_at || 0) - (a.created_at || 0)
  );
}

export function findByLinkId(linkId) {
  return Object.values(db.payments).find(
    payment => payment.link && payment.link.id === linkId
  ) || null;
}

export function audit(entry) {
  db.audit.unshift({
    ts: new Date().toISOString(),
    ...entry
  });

  db.audit = db.audit.slice(0, 2000);
}

export function listAudit() {
  return db.audit;
}

export function seenEvent(id) {
  return db.events.includes(id);
}

export function markEvent(id) {
  db.events.unshift(id);
  db.events = db.events.slice(0, 1000);
}

export function stats() {
  const payments = Object.values(db.payments);

  const count = status =>
    payments.filter(payment => payment.status === status).length;

  const valueFailed = payments.reduce(
    (total, payment) => total + (payment.amount_inr || 0),
    0
  );

  const valueRecovered = payments.reduce(
    (total, payment) => total + (payment.recovered_amount || 0),
    0
  );

  return {
    total: payments.length,
    awaiting: count('AWAITING_APPROVAL'),
    link_sent: count('LINK_SENT'),
    recovered: count('RECOVERED'),
    escalated: count('ESCALATED'),
    stopped: count('STOPPED'),
    expired: count('LINK_EXPIRED'),
    value_failed: valueFailed,
    value_recovered: valueRecovered,
    recovery_rate: valueFailed
      ? +((valueRecovered / valueFailed) * 100).toFixed(1)
      : 0
  };
}
