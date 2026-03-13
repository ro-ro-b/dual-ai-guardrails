/**
 * Admin API routes for DUAL guardrails management
 * Provides endpoints for monitoring and managing the guardrail system
 */

import express from 'express';

/**
 * Create admin API router
 * @param {Guardrail} guardrail - The guardrail instance
 * @param {Object} options - Options
 * @param {string} options.adminKey - Optional API key for authentication
 * @returns {Router} Express router with admin endpoints
 */
export function createAdminRouter(guardrail, options = {}) {
  const router = express.Router();
  const adminKey = options.adminKey || null;

  /**
   * Middleware to verify admin authentication
   */
  const verifyAdmin = (req, res, next) => {
    if (!adminKey) {
      return next();
    }

    const key = req.headers['x-admin-key'] || req.query.apiKey;
    if (key !== adminKey) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    next();
  };

  // Apply authentication to all routes
  router.use(verifyAdmin);

  /**
   * GET /admin/audit - Query audit log
   * Query parameters:
   * - operation: Filter by operation name
   * - decision: Filter by decision type
   * - status: Filter by status
   * - since: Filter by timestamp (ISO string or ms since epoch)
   * - limit: Limit results (default: 100)
   */
  router.get('/audit', (req, res) => {
    try {
      const filters = {};

      if (req.query.operation) {
        filters.operation = req.query.operation;
      }

      if (req.query.decision) {
        filters.decision = req.query.decision;
      }

      if (req.query.status) {
        filters.status = req.query.status;
      }

      if (req.query.since) {
        const sinceMs = isNaN(req.query.since) ? new Date(req.query.since).getTime() : parseInt(req.query.since, 10);
        filters.since = sinceMs;
      }

      if (req.query.limit) {
        filters.limit = parseInt(req.query.limit, 10);
      }

      const entries = guardrail.auditLog.query(filters);

      res.json({
        count: entries.length,
        entries,
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * GET /admin/pending - Get pending approval requests
   * Query parameters:
   * - operation: Filter by operation name
   * - agentId: Filter by agent ID
   */
  router.get('/pending', (req, res) => {
    try {
      const filters = {};

      if (req.query.operation) {
        filters.operation = req.query.operation;
      }

      if (req.query.agentId) {
        filters.agentId = req.query.agentId;
      }

      const pending = guardrail.approvalQueue.getPending(filters);

      res.json({
        count: pending.length,
        pending,
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * POST /admin/approve/:id - Approve an operation
   * Body:
   * - approver: Name/ID of person approving
   * - notes: Optional approval notes
   */
  router.post('/approve/:id', express.json(), (req, res) => {
    try {
      const approvalId = req.params.id;
      const approver = req.body.approver || 'admin';
      const notes = req.body.notes || null;

      const result = guardrail.approveOperation(approvalId, {
        approver,
        notes,
      });

      res.json({
        success: true,
        request: result,
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * POST /admin/deny/:id - Deny an operation
   * Body:
   * - reason: Reason for denial
   * - denier: Name/ID of person denying
   */
  router.post('/deny/:id', express.json(), (req, res) => {
    try {
      const approvalId = req.params.id;
      const reason = req.body.reason || 'No reason provided';
      const denier = req.body.denier || 'admin';

      const result = guardrail.denyOperation(approvalId, reason, {
        denier,
      });

      res.json({
        success: true,
        request: result,
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * GET /admin/stats - Get system statistics
   */
  router.get('/stats', (req, res) => {
    try {
      const stats = guardrail.getStats();

      res.json(stats);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * GET /admin/permissions - Get permission tier definitions
   */
  router.get('/permissions', (req, res) => {
    try {
      const { getAllTiers } = await import('./permissions.js');
      const tiers = getAllTiers();

      res.json(tiers);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * GET /admin/permissions/:operation - Get permission info for specific operation
   */
  router.get('/permissions/:operation', async (req, res) => {
    try {
      const { getTier } = await import('./permissions.js');
      const operation = req.params.operation;
      const tier = getTier(operation);

      if (!tier) {
        return res.status(404).json({ error: 'Operation not found' });
      }

      res.json(tier);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * GET /admin/health - Health check
   */
  router.get('/health', (req, res) => {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * POST /admin/reset-rate-limit - Reset rate limiting
   * Body:
   * - operation: Operation name (or null to reset all)
   */
  router.post('/reset-rate-limit', express.json(), (req, res) => {
    try {
      const operation = req.body.operation || null;

      guardrail.resetRateLimit(operation);

      res.json({
        success: true,
        message: operation ? `Reset rate limit for ${operation}` : 'Reset all rate limits',
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * GET /admin/audit/:id - Get specific audit entry
   */
  router.get('/audit/:id', (req, res) => {
    try {
      const entry = guardrail.auditLog.entries.find((e) => e.id === req.params.id);

      if (!entry) {
        return res.status(404).json({ error: 'Entry not found' });
      }

      res.json(entry);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  /**
   * GET /admin/approval/:id - Get specific approval request
   */
  router.get('/approval/:id', (req, res) => {
    try {
      const request = guardrail.approvalQueue.getRequest(req.params.id);

      if (!request) {
        const history = guardrail.approvalQueue.getHistory({ limit: 10000 });
        const historyRequest = history.find((r) => r.id === req.params.id);

        if (!historyRequest) {
          return res.status(404).json({ error: 'Request not found' });
        }

        return res.json(historyRequest);
      }

      res.json(request);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  return router;
}

export default createAdminRouter;
