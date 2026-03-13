/**
 * DUAL AI Guardrails - Main Entry Point
 * Exports the guardrail middleware and starts demo server when run directly
 */

import Guardrail from './guardrail.js';
import { RateLimiter } from './rate-limiter.js';
import { ApprovalQueue } from './approval-queue.js';
import { AuditLog } from './audit-log.js';
import { getTier, isAllowed, requiresApproval, isRateLimited, getAllTiers, getOperationsForTier } from './permissions.js';
import createAdminRouter from './admin-api.js';
import config, { validateConfig } from './config.js';

/**
 * Create a new guardrail instance with all components
 * @param {Object} options - Configuration options
 * @returns {Guardrail} Configured guardrail instance
 */
export function createGuardrail(options = {}) {
  const mergedOptions = { ...config, ...options };

  const rateLimiter = new RateLimiter({
    perMinute: mergedOptions.rateLimitPerMinute,
    perHour: mergedOptions.rateLimitPerHour,
  });

  const approvalQueue = new ApprovalQueue({
    timeoutMinutes: mergedOptions.approvalTimeoutMinutes,
  });

  const auditLog = new AuditLog({
    maxEntries: mergedOptions.auditMaxEntries,
  });

  return new Guardrail({
    rateLimiter,
    approvalQueue,
    auditLog,
  });
}

// Export all components and utilities
export {
  Guardrail,
  RateLimiter,
  ApprovalQueue,
  AuditLog,
  createAdminRouter,
  getTier,
  isAllowed,
  requiresApproval,
  isRateLimited,
  getAllTiers,
  getOperationsForTier,
  config,
  validateConfig,
};

/**
 * Start demo server if this file is run directly
 */
if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    validateConfig();
    const demoApp = await import('./demo.js');
  } catch (error) {
    console.error('Failed to start demo:', error.message);
    process.exit(1);
  }
}

export default {
  createGuardrail,
  Guardrail,
  RateLimiter,
  ApprovalQueue,
  AuditLog,
  createAdminRouter,
  permissions: {
    getTier,
    isAllowed,
    requiresApproval,
    isRateLimited,
    getAllTiers,
    getOperationsForTier,
  },
};
