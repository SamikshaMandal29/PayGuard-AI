
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as store from './store.js';

import {
  processPayment,
  executeRecovery,
  rejectPayment
} from './agent.js';

import {
  importFailedPayments,
  previewCsv
} from './import.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json({ limit: '1mb' }));

// Local development health check.
app.get('/health', (req, res) => {
  res.json({
    ok: true,
    application: 'PayGuard AI',
    mode: 'LOCAL'
  });
});

// Dashboard configuration.
app.get('/api/config', (req, res) => {
  res.json({
    mode: 'LOCAL',
    auto_execute: false,
    max_auto_amount: Number(process.env.MAX_AUTO_AMOUNT_INR || 5000),
    max_attempts: Number(process.env.MAX_ATTEMPTS || 3),
    webhook_enabled: false,
    ai_provider: 'Gemini adapter (authorised access required)'
  });
});

// Return imported payment records.
app.get('/api/payments', (req, res) => {
  res.json({
    payments: store.listPayments(),
    stats: store.stats()
  });
});

// Return audit history.
app.get('/api/audit', (req, res) => {
  res.json({
    audit: store.listAudit()
  });
});

// Preview CSV without importing or saving records.
app.post(
  '/api/import/preview',
  express.text({
    type: ['text/csv', 'text/plain'],
    limit: '10mb'
  }),
  (req, res) => {
    try {
      if (typeof req.body !== 'string' || !req.body.trim()) {
        return res.status(400).json({
          error: 'Please upload a non-empty CSV file.'
        });
      }

      const preview = previewCsv(req.body);

      res.json({
        success: true,
        ...preview
      });
    } catch (error) {
      res.status(400).json({
        error: error.message
      });
    }
  }
);

// Import CSV using the client's column mapping.
app.post(
  '/api/import',
  express.text({
    type: ['text/csv', 'text/plain'],
    limit: '10mb'
  }),
  (req, res) => {
    try {
      if (typeof req.body !== 'string' || !req.body.trim()) {
        return res.status(400).json({
          error: 'Please provide a non-empty CSV file.'
        });
      }

      const mappingHeader = req.headers['x-column-mapping'];

      if (!mappingHeader) {
        return res.status(400).json({
          error: 'Column mapping is required.'
        });
      }

      let mapping;

      try {
        mapping = JSON.parse(mappingHeader);
      } catch {
        return res.status(400).json({
          error: 'Invalid column mapping.'
        });
      }

      const result = importFailedPayments(req.body, mapping);

      res.json({
        success: true,
        ...result,
        stats: store.stats()
      });
    } catch (error) {
      res.status(400).json({
        error: error.message
      });
    }
  }
);

// Analyse a payment using the AI adapter and guardrails.
app.post('/api/payments/:id/analyze', async (req, res) => {
  try {
    const payment = await processPayment(req.params.id);
    res.json({ payment });
  } catch (error) {
    res.status(error.status || 500).json({
      error: error.message
    });
  }
});

// Human stop/rejection decision.
app.post('/api/payments/:id/reject', (req, res) => {
  try {
    const payment = rejectPayment(
      req.params.id,
      req.body?.note || ''
    );

    res.json({ payment });
  } catch (error) {
    res.status(error.status || 500).json({
      error: error.message
    });
  }
});

// Recovery execution is disabled in local mode.
app.post('/api/payments/:id/approve', async (req, res) => {
  try {
    const payment = await executeRecovery(req.params.id);
    res.json({ payment });
  } catch (error) {
    res.status(error.status || 500).json({
      error: error.message
    });
  }
});

// External provider sync is disabled.
app.post('/api/sync', (req, res) => {
  res.status(503).json({
    error: 'Provider sync is disabled in local mode.'
  });
});

// Payment-link tracking is disabled.
app.post('/api/refresh-links', (req, res) => {
  res.status(503).json({
    error: 'Payment-link tracking is disabled in local mode.'
  });
});

// Real payment orders are not created.
app.post('/api/test-order', (req, res) => {
  res.status(403).json({
    error: 'Payment order creation is disabled in the local prototype.'
  });
});

// Serve frontend files.
app.use(express.static(path.join(__dirname, '../public')));

// Unknown API endpoints.
app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'API endpoint not found.'
  });
});

// General error handler.
app.use((error, req, res, next) => {
  console.error(error);

  res.status(error.status || 500).json({
    error: 'An unexpected server error occurred.'
  });
});

const PORT = Number(process.env.PORT || 3000);

app.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('PayGuard AI is running in LOCAL mode.');
  console.log(`Dashboard: http://localhost:${PORT}`);
  console.log('External payment actions: disabled.');
  console.log('');
});
