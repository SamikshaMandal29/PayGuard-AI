
import * as store from './store.js';

// Parse CSV while preserving all columns and supporting quoted commas.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field.trim());
      field = '';
    } else if (char === '\n') {
      row.push(field.trim());
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }

  if (quoted) {
    throw new Error('CSV contains an unclosed quote.');
  }

  row.push(field.trim());
  if (row.some(value => value !== '')) rows.push(row);

  if (rows.length < 2) {
    throw new Error('CSV must contain a header and data rows.');
  }

  const headers = rows[0].map((value, index) => {
    const header = value.replace(/^\uFEFF/, '').trim();
    if (!header) return `Unnamed_Column_${index + 1}`;
    return header;
  });

  if (new Set(headers).size !== headers.length) {
    throw new Error('CSV contains duplicate column names. Please rename duplicate headers.');
  }

  const data = rows.slice(1).map(values => {
    const original = {};

    headers.forEach((header, index) => {
      original[header] = values[index] ?? '';
    });

    return original;
  });

  return { headers, data };
}

// Preview the uploaded file without importing anything.
export function previewCsv(csvText) {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    throw new Error('Please upload a non-empty CSV file.');
  }

  const { headers, data } = parseCsv(csvText);

  return {
    columns: headers,
    total_rows: data.length,
    sample_rows: data.slice(0, 5)
  };
}

// Import using the client's selected column mapping.
export function importFailedPayments(csvText, mapping = {}) {
  const { headers, data } = parseCsv(csvText);

  const requiredFields = ['transactionId', 'amount', 'status'];

  for (const field of requiredFields) {
    if (!mapping[field]) {
      throw new Error(`Please map the required field: ${field}`);
    }

    if (!headers.includes(mapping[field])) {
      throw new Error(`Mapped column not found: ${mapping[field]}`);
    }
  }

  const optionalFields = [
    'date',
    'hour',
    'paymentMethod',
    'bank',
    'failureReason',
    'city'
  ];

  for (const field of optionalFields) {
    if (mapping[field] && !headers.includes(mapping[field])) {
      throw new Error(`Mapped column not found: ${mapping[field]}`);
    }
  }

  let imported = 0;
  let skipped = 0;

  for (const row of data) {
    const getValue = field => {
      const column = mapping[field];
      return column ? String(row[column] ?? '').trim() : '';
    };

    const status = getValue('status').toLowerCase();

    if (status !== 'failed') {
      skipped++;
      continue;
    }

    const id = getValue('transactionId');
    const amount = Number(getValue('amount'));

    if (!id || !Number.isFinite(amount) || amount <= 0) {
      skipped++;
      continue;
    }

    if (store.getPayment(id)) {
      skipped++;
      continue;
    }

    const date = getValue('date');
    const hourText = getValue('hour');
    const hour = hourText === '' ? 0 : Number(hourText);

    if (
      hourText !== '' &&
      (!Number.isInteger(hour) || hour < 0 || hour > 23)
    ) {
      skipped++;
      continue;
    }

    let createdAt = 0;

    if (date) {
      const dateText = hourText === ''
        ? date
        : `${date}T${String(hour).padStart(2, '0')}:00:00`;

      const parsedDate = Date.parse(dateText);

      if (Number.isFinite(parsedDate)) {
        createdAt = Math.floor(parsedDate / 1000);
      }
    }

    // Keep the complete original row, including unmapped columns.
    store.upsertPayment({
      id,
      amount_inr: amount,
      currency: 'INR',
      status: 'FAILED',
      attempts: 0,

      method: getValue('paymentMethod') || null,
      bank: getValue('bank') || null,
      city: getValue('city') || null,

      error_description: getValue('failureReason') || null,
      error_reason: getValue('failureReason') || 'Unknown',

      email: null,
      contact: null,

      created_at: createdAt,

      // Original client data is retained separately.
      raw_fields: row,
      source_columns: headers,
      data_source: 'CSV import'
    });

    store.audit({
      payment_id: id,
      type: 'csv_imported',
      source: 'CSV import',
      amount_inr: amount
    });

    imported++;
  }

  return {
    imported,
    skipped,
    total: data.length
  };
}
