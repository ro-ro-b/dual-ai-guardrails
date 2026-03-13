/**
 * Main guardrail middleware for DUAL operations
 * Enforces permission checks, rate limiting, and approval workflows
 */

import { getTier, requiresApproval, isRateLimited } from './permissions.js';
import { RateLimiter } from './rate-limiter.js';
import { ApprovalQueue } from './approval-queue.js';
import { AuditLog } from './audit-log.js';
import crypto from 'crypto';

/**
 * Guardrail wrapper for safe operation execution
 */
export class Guardrail {
  /**
   * Initialize guardrail system
   * @param {Object} options - Configuration options
   * @param {RateLimiter} options.rateLimiter - Rate limiter instance
   * @param {ApprovalQueue} options.approvalQueue - Approval queue instance
   * @param {AuditLog} options.auditLog - Audit log instance
   * @param {Function} options.executor - Function to execute operations
   */
  constructor(options = {}) {
    this.rateLimiter = options.rateLimiter || new RateLimiter();
    this.approvalQueue = options.approvalQueue || new ApprovalQueue();
    this.auditLog = options.auditLog || new AuditLog();
    this.executor = options.executor || null;
  }

  /**
   * Safely execute a DUAL operation with guardrail checks
   * Enforces: forbidden check → rate limit → approval → execution
   *
   * @param {string} operation - The operation name
   * @param {Object} params - Operation parameters
   * @param {Object} context - Execution context
   * @param {Function} context.handler - Function to execute the operation
   * @param {string} context.agentId - ID of the requesting agent
   * @param {string} context.reason - Reason for the operation
   * @param {string} context.ipAddress - IP address of requester
   * @returns {Promise<Object>} Result object with decision and outcome
   */
  async safeExecute(operation, params = {}, context = {}) {
    const requestId = crypto.randomUUID();
    const startTime = Date.now();

    try {
      // Validate inputs
      if (!operation || typeof operation !== 'string') {
        throw new Error('Operation must be a non-empty string');
      }
      if (typeof params !== 'object' || params === null) {
        throw new Error('Params must be an object');
      }

      const result = {
        id: requestId,
        operation,
        timestamp: startTime,
        decision: null,
        approvalId: null,
        status: null,
        result: null,
        error: null,
        executionTime: null,
      };

      // Step 1: Permission check (forbidden tier)
      const tier = getTier(operation);
      if (!tier) {
        result.decision = 'unknown-operation';
        result.status = 'denied';
        result.error = `Unknown operation: ${operation}`;

        this.logAudit({
          id: requestId,
          operation,
          decision: result.decision,
          status: result.status,
          context,
          error: result.error,
        });

        return result;
      }

      if (tier.tier === 'forbidden') {
        result.decision = 'forbidden';
        result.status = 'denied';
        result.error = `Operation ${operation} is forbidden`;

        this.logAudit({
          id: requestId,
          operation,
          decision: result.decision,
          status: result.status,
          context,
          error: result.error,
        });

        return result;
      }

      // Step 2: Rate limiting check
      if (isRateLimited(operation)) {
        const rateLimitResult = this.rateLimiter.check(operation);

        if (!rateLimitResult.allowed) {
          result.decision = 'rate-limited';
          result.status = 'denied';
          result.error = `Rate limit exceeded for ${operation}`;
          result.rateLimit = rateLimitResult;

          this.logAudit({
            id: requestId,
            operation,
            decision: result.decision,
            status: result.status,
            context,
            error: result.error,
          });

          return result;
        }

        result.rateLimit = rateLimitResult;
      }

      // Step 3: Approval check
      if (requiresApproval(operation)) {
        const approvalId = this.approvalQueue.requestApproval(operation, params, context);
        result.approvalId = approvalId;
        result.decision = 'approval-required';
        result.status = 'pending-approval';

        this.logAudit({
          id: requestId,
          operation,
          decision: result.decision,
          status: result.status,
          context,
        });

        return result;
      }

      // Step 4: Execute the operation
      if (!context.handler || typeof context.handler !== 'function') {
        result.decision = 'allowed';
        result.status = 'no-handler';
        result.error = 'No handler function provided';

        this.logAudit({
          id: requestId,
          operation,
          decision: result.decision,
          status: result.status,
          context,
          error: result.error,
        });

        return result;
      }

      const executionStartTime = Date.now();
      const executionResult = await context.handler(params);
      const executionTime = Date.now() - executionStartTime;

      result.decision = 'allowed';
      result.status = 'executed';
      result.result = executionResult;
      result.executionTime = executionTime;

      this.logAudit({
        id: requestId,
        operation,
        decision: result.decision,
        status: result.status,
        context,
        executionTime,
      });

      return result;
    } catch (error) {
      const executionTime = Date.now() - startTime;

      const result = {
        id: requestId,
        operation,
        timestamp: startTime,
        decision: 'error',
        status: 'error',
        result: null,
        error: error.message,
        executionTime,
      };

      this.logAudit({
        id: requestId,
        operation,
        decision: result.decision,
        status: result.status,
        context,
        error: error.message,
        executionTime,
      });

      return result;
    }
  }

  /**
   * Execute an operation that requires approval
   * Call this after approval has been granted
   *
   * @param {string} approvalId - The approval request ID
   * @param {Object} params - Operation parameters
   * @param {Object} context - Execution context
   * @returns {Promise<Object>} Execution result
   */
  async executeApproved(approvalId, params = {}, context = {}) {
    const request = this.approvalQueue.getRequest(approvalId);

    if (!request) {
      throw new Error(`Approval request ${approvalId} not found`);
    }

    if (request.status !== 'approved') {
      throw new Error(`Approval request ${approvalId} is not approved (status: ${request.status})`);
    }

    // Execute the operation
    return this.safeExecute(request.operation, params, context);
  }

  /**
   * Log an operation to the audit trail
   * @private
   */
  logAudit(entry) {
    this.auditLog.log(entry);
  }

  /**
   * Get guardrail statistics
   * @returns {Object} Combined statistics from all guardrail components
   */
  getStats() {
    return {
      audit: this.auditLog.getStats(),
      approval: this.approvalQueue.getStats(),
      rateLimit: this.rateLimiter.getStats(),
      trackedOperations: this.rateLimiter.getTrackedOperations(),
    };
  }

  /**
   * Get pending approvals
   * @param {Object} filters - Optional filters
   * @returns {Array<Object>}
   */
  getPendingApprovals(filters = {}) {
    return this.approvalQueue.getPending(filters);
  }

  /**
   * Approve a pending operation
   * @param {string} approvalId - The approval request ID
   * @param {Object} context - Approval context (approver, notes)
   * @returns {Object} The approved request
   */
  approveOperation(approvalId, context = {}) {
    return this.approvalQueue.approve(approvalId, context);
  }

  /**
   * Deny a pending operation
   * @param {string} approvalId - The approval request ID
   * @param {string} reason - Reason for denial
   * @param {Object} context - Denial context
   * @returns {Object} The denied request
   */
  denyOperation(approvalId, reason = '', context = {}) {
    return this.approvalQueue.deny(approvalId, reason, context);
  }

  /**
   * Reset rate limiting for an operation
   * @param {string} operation - Operation name or null for all
   */
  resetRateLimit(operation = null) {
    this.rateLimiter.reset(operation);
  }

  /**
   * Shutdown guardrail system
   */
  shutdown() {
    this.rateLimiter.shutdown();
  }
}

export default Guardrail;
