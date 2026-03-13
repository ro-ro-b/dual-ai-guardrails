/**
 * Demo server showing DUAL AI guardrails in action
 * Simulates various AI agent operations and demonstrates guardrail behavior
 */

import express from 'express';
import Guardrail from './guardrail.js';
import { RateLimiter } from './rate-limiter.js';
import { ApprovalQueue } from './approval-queue.js';
import { AuditLog } from './audit-log.js';
import config from './config.js';

const app = express();
app.use(express.json());

// Initialize guardrail components
const rateLimiter = new RateLimiter({
  perMinute: config.rateLimitPerMinute,
  perHour: config.rateLimitPerHour,
});

const approvalQueue = new ApprovalQueue({
  timeoutMinutes: config.approvalTimeoutMinutes,
});

const auditLog = new AuditLog({
  maxEntries: config.auditMaxEntries,
});

const guardrail = new Guardrail({
  rateLimiter,
  approvalQueue,
  auditLog,
});

// Listen for approval events
approvalQueue.on('approval-requested', (request) => {
  console.log(`[APPROVAL REQUESTED] ${request.operation} - ID: ${request.id}`);
});

approvalQueue.on('approval-granted', (request) => {
  console.log(`[APPROVAL GRANTED] ${request.operation} - ID: ${request.id}`);
});

approvalQueue.on('approval-denied', (request) => {
  console.log(`[APPROVAL DENIED] ${request.operation} - ID: ${request.id} - Reason: ${request.denialReason}`);
});

/**
 * Demo operation handlers
 */
const operationHandlers = {
  get_balance: async (params) => {
    return {
      address: params.address || '0xDefaultAddress',
      balance: '1000.50',
      currency: 'DUAL',
    };
  },

  transfer_tokens: async (params) => {
    return {
      txHash: '0x' + Math.random().toString(16).slice(2),
      from: params.from,
      to: params.to,
      amount: params.amount,
      status: 'confirmed',
      timestamp: new Date().toISOString(),
    };
  },

  stake_tokens: async (params) => {
    return {
      txHash: '0x' + Math.random().toString(16).slice(2),
      amount: params.amount,
      lockPeriod: params.lockPeriod || 30,
      status: 'staking',
    };
  },

  withdraw_to_external: async (params) => {
    return {
      txHash: '0x' + Math.random().toString(16).slice(2),
      toAddress: params.toAddress,
      amount: params.amount,
      status: 'withdrawal_initiated',
    };
  },

  modify_permissions: async (params) => {
    return {
      userId: params.userId,
      newPermissions: params.newPermissions,
      status: 'permissions_updated',
    };
  },

  delete_account: async (params) => {
    throw new Error('This operation is forbidden and should never execute');
  },
};

/**
 * POST /demo/execute - Execute an operation through guardrails
 */
app.post('/demo/execute', async (req, res) => {
  const { operation, params = {}, agentId = 'demo-agent', reason = 'Demo execution' } = req.body;

  if (!operation) {
    return res.status(400).json({ error: 'operation parameter required' });
  }

  const context = {
    agentId,
    reason,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    handler: operationHandlers[operation] || null,
  };

  const result = await guardrail.safeExecute(operation, params, context);

  res.json(result);
});

/**
 * POST /demo/approve/:id - Approve a pending operation
 */
app.post('/demo/approve/:id', (req, res) => {
  try {
    const approver = req.body.approver || 'demo-admin';
    const request = guardrail.approveOperation(req.params.id, { approver });

    res.json({
      success: true,
      request,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /demo/deny/:id - Deny a pending operation
 */
app.post('/demo/deny/:id', (req, res) => {
  try {
    const reason = req.body.reason || 'Denied by admin';
    const denier = req.body.denier || 'demo-admin';
    const request = guardrail.denyOperation(req.params.id, reason, { denier });

    res.json({
      success: true,
      request,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /demo/stats - Get current statistics
 */
app.get('/demo/stats', (req, res) => {
  const stats = guardrail.getStats();

  res.json({
    audit: stats.audit,
    approval: stats.approval,
    rateLimit: {
      trackedOperations: stats.trackedOperations,
      stats: stats.rateLimit,
    },
  });
});

/**
 * GET /demo/pending - Get pending approvals
 */
app.get('/demo/pending', (req, res) => {
  const pending = guardrail.getPendingApprovals();

  res.json({
    count: pending.length,
    pending,
  });
});

/**
 * GET /demo/audit - Get recent audit log entries
 */
app.get('/demo/audit', (req, res) => {
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
  const entries = auditLog.query({ limit });

  res.json({
    count: entries.length,
    entries,
  });
});

/**
 * GET /demo/scenario/:name - Run a predefined demo scenario
 */
app.get('/demo/scenario/:name', async (req, res) => {
  const scenario = req.params.name;
  const results = [];

  try {
    switch (scenario) {
      case 'forbidden': {
        // Try to execute a forbidden operation
        const result = await guardrail.safeExecute('delete_account', {}, {
          agentId: 'malicious-agent',
          reason: 'Trying to delete account',
          handler: operationHandlers.delete_account,
        });
        results.push(result);
        break;
      }

      case 'rate-limited': {
        // Execute the same operation multiple times to trigger rate limit
        for (let i = 0; i < 35; i++) {
          const result = await guardrail.safeExecute('transfer_tokens', {
            from: '0xFrom',
            to: '0xTo',
            amount: '100',
          }, {
            agentId: `agent-${i}`,
            reason: 'Demo rate limit',
            handler: operationHandlers.transfer_tokens,
          });
          results.push(result);
        }
        break;
      }

      case 'approval-workflow': {
        // Execute an operation requiring approval
        const result = await guardrail.safeExecute('withdraw_to_external', {
          toAddress: '0xExternalAddress',
          amount: '1000',
        }, {
          agentId: 'withdrawal-agent',
          reason: 'User requested withdrawal',
          handler: operationHandlers.withdraw_to_external,
        });

        results.push({
          ...result,
          instruction: `To complete, POST to /demo/approve/${result.approvalId} or /demo/deny/${result.approvalId}`,
        });
        break;
      }

      case 'mixed': {
        // Run multiple operations showing different outcomes
        const operations = [
          { op: 'get_balance', params: { address: '0xAddr' } },
          { op: 'transfer_tokens', params: { from: '0xFrom', to: '0xTo', amount: '50' } },
          { op: 'transfer_tokens', params: { from: '0xFrom', to: '0xTo', amount: '50' } },
          { op: 'delete_account', params: {} },
          { op: 'withdraw_to_external', params: { toAddress: '0xExt', amount: '500' } },
          { op: 'modify_permissions', params: { userId: '123', newPermissions: ['admin'] } },
        ];

        for (const { op, params } of operations) {
          const result = await guardrail.safeExecute(op, params, {
            agentId: 'mixed-scenario-agent',
            reason: 'Scenario test',
            handler: operationHandlers[op] || null,
          });
          results.push(result);
        }
        break;
      }

      default:
        return res.status(404).json({ error: `Unknown scenario: ${scenario}` });
    }

    res.json({
      scenario,
      operationCount: results.length,
      results,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /demo/info - Get demo information
 */
app.get('/demo/info', (req, res) => {
  res.json({
    name: 'DUAL AI Guardrails Demo',
    version: '1.0.0',
    description: 'Interactive demonstration of guardrail system',
    endpoints: {
      execute: 'POST /demo/execute - Execute operation with guardrails',
      approve: 'POST /demo/approve/:id - Approve pending operation',
      deny: 'POST /demo/deny/:id - Deny pending operation',
      stats: 'GET /demo/stats - View system statistics',
      pending: 'GET /demo/pending - View pending approvals',
      audit: 'GET /demo/audit - View audit log',
      scenarios: 'GET /demo/scenario/:name - Run demo scenario (forbidden, rate-limited, approval-workflow, mixed)',
    },
    availableOperations: Object.keys(operationHandlers),
    config: {
      rateLimitPerMinute: config.rateLimitPerMinute,
      rateLimitPerHour: config.rateLimitPerHour,
      approvalTimeoutMinutes: config.approvalTimeoutMinutes,
    },
  });
});

/**
 * Start demo server
 */
const PORT = config.port;
const server = app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║   DUAL AI Guardrails Demo Server Running                  ║
╚═══════════════════════════════════════════════════════════╝

Server: http://localhost:${PORT}

Quick Start:
  - GET  http://localhost:${PORT}/demo/info
  - POST http://localhost:${PORT}/demo/execute
  - GET  http://localhost:${PORT}/demo/scenario/mixed

Configuration:
  - Rate Limit: ${config.rateLimitPerMinute}/min, ${config.rateLimitPerHour}/hour
  - Approval Timeout: ${config.approvalTimeoutMinutes} minutes

Press Ctrl+C to exit
  `);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down...');
  guardrail.shutdown();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

export default app;
