
const $ = selector => document.querySelector(selector);

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

const inr = value =>
  '₹' + Number(value || 0).toLocaleString('en-IN');

const label = value =>
  String(value || '').replace(/_/g, ' ');

const FIELD_CONFIG = [
  {
    key: 'transactionId',
    name: 'Transaction ID',
    required: true,
    aliases: ['transaction_id', 'transactionid', 'payment_id', 'paymentid', 'id', 'reference_id']
  },
  {
    key: 'amount',
    name: 'Amount',
    required: true,
    aliases: ['amount', 'amount_inr', 'transaction_amount', 'value', 'payment_amount']
  },
  {
    key: 'status',
    name: 'Transaction status',
    required: true,
    aliases: ['status', 'payment_status', 'transaction_status', 'result']
  },
  {
    key: 'date',
    name: 'Transaction date',
    aliases: ['date', 'transaction_date', 'payment_date', 'created_at']
  },
  {
    key: 'hour',
    name: 'Transaction hour',
    aliases: ['hour', 'transaction_hour']
  },
  {
    key: 'paymentMethod',
    name: 'Payment method',
    aliases: ['payment_mode', 'payment_method', 'method', 'mode']
  },
  {
    key: 'bank',
    name: 'Bank',
    aliases: ['bank', 'bank_name', 'issuer']
  },
  {
    key: 'failureReason',
    name: 'Failure reason',
    aliases: ['failure_reason', 'error_reason', 'error_description', 'error_message', 'reason']
  },
  {
    key: 'city',
    name: 'City',
    aliases: ['city', 'location', 'transaction_city']
  }
];

let state = {
  payments: [],
  stats: {},
  config: {}
};

let selectedFile = null;
let csvText = '';
let previewData = null;
let currentMapping = {};

async function api(path, options = {}) {
  const response = await fetch('/api' + path, {
    ...options,
    headers: {
      ...(options.headers || {})
    }
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || response.statusText);
  }

  return result;
}

function toast(message, kind = '') {
  const element = $('#toast');
  element.textContent = message;
  element.className = 'toast show ' + kind;

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    element.className = 'toast';
  }, 4500);
}

async function busy(button, text, callback) {
  const original = button.textContent;

  button.disabled = true;
  button.textContent = text;

  try {
    await callback();
  } catch (error) {
    toast(error.message, 'err');
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

async function load() {
  const [config, data] = await Promise.all([
    api('/config'),
    api('/payments')
  ]);

  state = {
    ...data,
    config
  };

  render();
}

function render() {
  const config = state.config;
  const stats = state.stats;

  $('#mode').textContent = config.mode + ' MODE';
  $('#mode').className =
    'chip ' + (config.mode === 'LIVE' ? 'live' : 'test');

  $('#auto').textContent = 'Human review only';

  const cards = [
    ['Failed payments', stats.total, 'blue'],
    ['Awaiting approval', stats.awaiting, 'amber'],
    ['Escalated', stats.escalated, 'blue'],
    ['Stopped', stats.stopped, 'red'],
    ['Value failed', inr(stats.value_failed), 'red'],
    ['Value recovered', inr(stats.value_recovered), 'green']
  ];

  $('#stats').innerHTML = cards.map(([title, value, color]) => `
    <div class="stat ${color}">
      <div class="v">${esc(value)}</div>
      <div class="l">${esc(title)}</div>
    </div>
  `).join('');

  $('#empty').hidden = state.payments.length > 0;

  $('#rows').innerHTML = state.payments.map(payment => `
    <tr>
      <td>
        <div class="mono">${esc(payment.id)}</div>
        <div class="sub">${esc(payment.method || '-')}</div>
      </td>

      <td>
        <b>${inr(payment.amount_inr)}</b>
      </td>

      <td>
        ${esc(payment.error_reason || '-')}
        <div class="sub">${esc(payment.error_description || '')}</div>
      </td>

      <td>
        <span class="badge b-${esc(payment.status)}">
          ${esc(label(payment.status))}
        </span>
      </td>

      <td>
        <button class="btn" data-open="${esc(payment.id)}">
          Review
        </button>
      </td>
    </tr>
  `).join('');
}

// Automatically suggest mappings based on common column names.
function suggestMapping(columns) {
  const normalise = value =>
    value.toLowerCase().replace(/[^a-z0-9]/g, '');

  const result = {};

  for (const field of FIELD_CONFIG) {
    const possibleNames = [
      field.key,
      field.name,
      ...(field.aliases || [])
    ].map(normalise);

    const match = columns.find(column =>
      possibleNames.includes(normalise(column))
    );

    result[field.key] = match || '';
  }

  return result;
}

function renderMapping() {
  const container = $('#mappingFields');

  container.innerHTML = FIELD_CONFIG.map(field => {
    const options = previewData.columns.map(column => `
      <option
        value="${esc(column)}"
        ${currentMapping[field.key] === column ? 'selected' : ''}
      >
        ${esc(column)}
      </option>
    `).join('');

    return `
      <div class="mapping-field" style="margin:14px 0">
        <label>
          <strong>${esc(field.name)}</strong>
          ${field.required
            ? '<span class="sub">Required</span>'
            : '<span class="sub">Optional</span>'}
        </label>

        <select
          class="mapping-select"
          data-field="${esc(field.key)}"
          style="display:block;width:100%;padding:10px;margin-top:6px"
        >
          <option value="">-- Do not map --</option>
          ${options}
        </select>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.mapping-select').forEach(select => {
    select.addEventListener('change', () => {
      currentMapping[select.dataset.field] = select.value;
      validateMapping();
    });
  });

  validateMapping();
}

function validateMapping() {
  const required = FIELD_CONFIG.filter(field => field.required);

  const mapped = required.every(field =>
    Boolean(currentMapping[field.key])
  );

  const selectedColumns = Object.values(currentMapping).filter(Boolean);
  const unique = new Set(selectedColumns).size === selectedColumns.length;

  $('#importBtn').disabled = !mapped || !unique;

  if (!mapped) {
    $('#importStatus').textContent =
      'Please map all required fields before importing.';
  } else if (!unique) {
    $('#importStatus').textContent =
      'Each PayGuard field must use a different source column.';
  } else {
    $('#importStatus').textContent =
      'Column mapping looks valid. You can import the dataset.';
  }
}

// Preview the uploaded CSV.
async function previewFile() {
  const file = selectedFile;

  if (!file) {
    throw new Error('Please select a CSV file.');
  }

  if (!file.name.toLowerCase().endsWith('.csv')) {
    throw new Error('Please select a CSV file.');
  }

  if (file.size > 10 * 1024 * 1024) {
    throw new Error('File size must be below 10 MB.');
  }

  csvText = await file.text();

  const result = await api('/import/preview', {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain'
    },
    body: csvText
  });

  previewData = result;
  currentMapping = suggestMapping(result.columns);

  $('#previewSummary').textContent =
    `${result.total_rows} rows detected · ${result.columns.length} columns detected`;

  $('#previewHeaders').innerHTML = `
    <tr>
      ${result.columns.map(column =>
        `<th>${esc(column)}</th>`
      ).join('')}
    </tr>
  `;

  $('#previewRows').innerHTML = result.sample_rows.map(row => `
    <tr>
      ${result.columns.map(column =>
        `<td>${esc(row[column])}</td>`
      ).join('')}
    </tr>
  `).join('');

  $('#previewSection').hidden = false;
  $('#mappingSection').hidden = false;

  renderMapping();

  toast('Dataset preview ready. Check your column mappings.', 'ok');
}

// Import after the client confirms the mapping.
async function importFile() {
  if (!previewData || !csvText) {
    throw new Error('Preview the dataset first.');
  }

  validateMapping();

  if ($('#importBtn').disabled) {
    throw new Error('Please correct the column mappings.');
  }

  const button = $('#importBtn');

  await busy(button, 'Importing...', async () => {
    const result = await api('/import', {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        'X-Column-Mapping': JSON.stringify(currentMapping)
      },
      body: csvText
    });

    toast(
      `Imported ${result.imported} failed transactions. Skipped ${result.skipped}.`,
      'ok'
    );

    selectedFile = null;
    csvText = '';
    previewData = null;
    currentMapping = {};

    $('#csvFile').value = '';
    $('#previewSection').hidden = true;
    $('#mappingSection').hidden = true;
    $('#previewBtn').disabled = true;
    $('#importStatus').textContent = '';

    await load();
  });
}

// Payment review.
function openModal(id) {
  const payment = state.payments.find(item => item.id === id);

  if (!payment) return;

  const analysis = payment.analysis;

  $('#modalBody').innerHTML = `
    <h3>
      ${inr(payment.amount_inr)}
      <span class="badge">${esc(label(payment.status))}</span>
    </h3>

    <div class="kv">
      <div class="k">Payment</div>
      <div>${esc(payment.id)}</div>

      <div class="k">Method</div>
      <div>${esc(payment.method || '-')}</div>

      <div class="k">Bank</div>
      <div>${esc(payment.bank || '-')}</div>

      <div class="k">City</div>
      <div>${esc(payment.city || '-')}</div>

      <div class="k">Failure</div>
      <div>${esc(payment.error_description || '-')}</div>
    </div>

    ${analysis ? `
      <div class="box">
        <b>Diagnosis:</b> ${esc(analysis.diagnosis)}
        <br>
        <b>Reasoning:</b> ${esc(analysis.reasoning)}
        <br>
        <b>AI recommendation:</b> ${esc(label(analysis.action))}
        <br>
        <b>Final action:</b> ${esc(label(analysis.final_action))}
        <br>
        <b>Confidence:</b> ${esc(analysis.confidence)}%
        ${analysis.guardrail
          ? `<br><b>Guardrail:</b> ${esc(analysis.guardrail)}`
          : ''}
      </div>
    ` : `
      <div class="box">Not analysed yet.</div>
    `}

    <div class="box">
      <b>Original uploaded fields</b>
      <div class="sub">
        ${Object.entries(payment.raw_fields || {}).map(([key, value]) =>
          `<div>${esc(key)}: ${esc(value)}</div>`
        ).join('') || 'No original fields available.'}
      </div>
    </div>

    <div class="actions">
      <button class="btn" id="mAnalyze">Analyse failure</button>
      ${payment.status !== 'STOPPED' && payment.status !== 'RECOVERED'
        ? '<button class="btn danger" id="mReject">Stop recovery</button>'
        : ''}
    </div>
  `;

  $('#modalBg').hidden = false;

  $('#mAnalyze').addEventListener('click', event => {
    busy(event.target, 'Analysing...', async () => {
      await api(`/payments/${encodeURIComponent(id)}/analyze`, {
        method: 'POST',
        body: JSON.stringify({})
      });

      $('#modalBg').hidden = true;
      await load();
      toast('Analysis completed.', 'ok');
    });
  });

  const rejectButton = $('#mReject');

  if (rejectButton) {
    rejectButton.addEventListener('click', () => {
      if (!confirm('Stop recovery for this payment?')) return;

      busy(rejectButton, 'Stopping...', async () => {
        await api(`/payments/${encodeURIComponent(id)}/reject`, {
          method: 'POST',
          body: JSON.stringify({})
        });

        $('#modalBg').hidden = true;
        await load();
        toast('Recovery stopped.', 'ok');
      });
    });
  }
}

// Audit history.
async function showAudit() {
  const result = await api('/audit');
  const audit = result.audit || [];

  $('#auditList').innerHTML = audit.length
    ? audit.map(entry => `
        <div class="audit">
          <b>${esc(entry.type)}</b>
          · ${esc(entry.payment_id)}
          · ${esc(entry.ts)}
        </div>
      `).join('')
    : '<p class="empty">No audit entries yet.</p>';
}

function setView(view) {
  $('#paymentsView').hidden = view !== 'payments';
  $('#auditView').hidden = view !== 'audit';

  $('#viewPayments').classList.toggle('active', view === 'payments');
  $('#viewAudit').classList.toggle('active', view === 'audit');

  if (view === 'audit') {
    showAudit().catch(error => toast(error.message, 'err'));
  }
}

// Event listeners.
$('#csvFile').addEventListener('change', event => {
  selectedFile = event.target.files[0] || null;

  $('#previewBtn').disabled = !selectedFile;
  $('#previewSection').hidden = true;
  $('#mappingSection').hidden = true;

  $('#importStatus').textContent = selectedFile
    ? `Selected: ${selectedFile.name}`
    : '';
});

$('#previewBtn').addEventListener('click', event => {
  busy(event.target, 'Reading CSV...', previewFile);
});

$('#importBtn').addEventListener('click', importFile);

$('#viewPayments').addEventListener('click', () => setView('payments'));
$('#viewAudit').addEventListener('click', () => setView('audit'));

$('#rows').addEventListener('click', event => {
  const button = event.target.closest('[data-open]');

  if (button) {
    openModal(button.dataset.open);
  }
});

$('#closeModal').addEventListener('click', () => {
  $('#modalBg').hidden = true;
});

$('#modalBg').addEventListener('click', event => {
  if (event.target.id === 'modalBg') {
    $('#modalBg').hidden = true;
  }
});

// Start dashboard.
load().catch(error => toast(error.message, 'err'));
