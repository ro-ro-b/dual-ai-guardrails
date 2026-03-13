/**
 * Human-in-the-loop approval system for DUAL operations
 * Manages approval requests, decisions, and notifications
 */

import { EventEmitter } from 'events';
import crypto from 'crypto';

/**
 * Approval queue for managing high-risk operations
 */
export class ApprovalQueue extends EventEmitter {
  /**
   * Initialize approval queue
   * @param {Object} options - Configuration options
   * @param {number} options.timeoutMinutes - How long to wait for approval (default: 60)
   */
  constructor(options = {}) {
    super();
    this.timeoutMinutes = options.timeoutMinutes || 60;
    this.requests = new Map();
    this.history = [];
    this.maxHistory = 10000;
  }

  /**
   * Request approval for an operation
   * @param {string} operation - The operation name
   * @param {Object} params - Operation parameters
   * @param {Object} context - Additional context (agent info, reason, etc.)
   * @returns {string} Request ID
   */
  requestApproval(operation, params = {}, context = {}) {
    const id = crypto.randomUUID();
    const timestamp = Date.now();
    const timeoutTime = timestamp + this.timeoutMinutes * 60 * 1000;

    const request = {
      id,
      operation,
      params,
      context: {
        agentId: context.agentId || 'unknown-agent',
        reason: context.reason || 'No reason provided',
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        ...context,
      },
      status: 'pending',
      createdAt: timestamp,
      expiresAt: timeoutTime,
      approvedAt: null,
      deniedAt: null,
      approvedBy: null,
      deniedBy: null,
      denialReason: null,
    };

    this.requests.set(id, request);

    // Emit event for notification integration
    this.emit('approval-requested', request);

    // Set auto-expiration
    setTimeout(() => {
      if (this.requests.has(id) && this.requests.get(id).status === 'pending') {
        this.deny(id, 'Request expired - no decision within timeout period');
      }
    }, this.timeoutMinutes * 60 * 1000);

    return id;
  }

  /**
   * Approve a pending request
   * @param {string} id - The request ID
   * @param {Object} approvalContext - Approval metadata (approver, notes, etc.)
   * @returns {Object|null} The approved request or null if not found
   */
  approve(id, approvalContext = {}) {
    const request = this.requests.get(id);
    if (!request) {
      throw new Error(`Request ${id} not found`);
    }

    if (request.status !== 'pending') {
      throw new Error(`Request ${id} is not pending (status: ${request.status})`);
    }

    request.status = 'approved';
    request.approvedAt = Date.now();
    request.approvedBy = approvalContext.approver || 'system';

    this.addToHistory(request);
    this.emit('approval-granted', request);

    return request;
  }

  /**
   * Deny a pending request
   * @param {string} id - The request ID
   * @param {string} reason - Reason for denial
   * @param {Object} denialContext - Denial metadata (denier, notes, etc.)
   * @returns {Object|null} The denied request or null if not found
   */
  deny(id, reason = 'No reason provided', denialContext = {}) {
    const request = this.requests.get(id);
    if (!request) {
      throw new Error(`Request ${id} not found`);
    }

    if (request.status !== 'pending') {
      // Allow re-denying expired requests
      if (request.status !== 'pending') {
        return null;
      }
    }

    request.status = 'denied';
    request.deniedAt = Date.now();
    request.deniedBy = denialContext.denier || 'system';
    request.denialReason = reason;

    this.addToHistory(request);
    this.emit('approval-denied', request);

    return request;
  }

  /**
   * Get all pending approval requests
   * @param {Object} filters - Optional filters
   * @param {string} filters.operation - Filter by operation name
   * @param {string} filters.agentId - Filter by agent ID
   * @returns {Array<Object>} Pending requests
   */
  getPending(filters = {}) {
    const pending = Array.from(this.requests.values()).filter((r) => r.status === 'pending');

    if (filters.operation) {
      return pending.filter((r) => r.operation === filters.operation);
    }

    if (filters.agentId) {
      return pending.filter((r) => r.context.agentId === filters.agentId);
    }

    return pending;
  }

  /**
   * Get approval history with optional filtering
   * @param {Object} filters - Optional filters
   * @param {string} filters.operation - Filter by operation name
   * @param {string} filters.status - Filter by status (approved, denied)
   * @param {number} filters.since - Filter by timestamp (ms since epoch)
   * @param {number} filters.limit - Limit results (default: 100)
   * @returns {Array<Object>} Matching history entries
   */
  getHistory(filters = {}) {
    let results = [...this.history];

    if (filters.operation) {
      results = results.filter((r) => r.operation === filters.operation);
    }

    if (filters.status) {
      results = results.filter((r) => r.status === filters.status);
    }

    if (filters.since) {
      results = results.filter((r) => r.createdAt >= filters.since);
    }

    // Return newest first, with optional limit
    const limit = filters.limit || 100;
    return results.reverse().slice(0, limit);
  }

  /**
   * Get a specific request
   * @param {string} id - The request ID
   * @returns {Object|null} The request or null if not found
   */
  getRequest(id) {
    return this.requests.get(id) || null;
  }

  /**
   * Get approval statistics
   * @returns {Object} Statistics about approval workflow
   */
  getStats() {
    const pending = this.getPending();
    const approved = this.history.filter((r) => r.status === 'approved');
    const denied = this.history.filter((r) => r.status === 'denied');

    return {
      pending: pending.length,
      approved: approved.length,
      denied: denied.length,
      total: pending.length + approved.length + denied.length,
      approvalRate: approved.length / (approved.length + denied.length) || 0,
      avgApprovalTime: this.calculateAvgApprovalTime(approved),
    };
  }

  /**
   * Calculate average approval time
   * @private
   * @param {Array<Object>} approved - Approved requests
   * @returns {number} Average time in milliseconds
   */
  calculateAvgApprovalTime(approved) {
    if (approved.length === 0) return 0;
    const total = approved.reduce((sum, r) => sum + (r.approvedAt - r.createdAt), 0);
    return total / approved.length;
  }

  /**
   * Add request to history
   * @private
   */
  addToHistory(request) {
    this.history.push(request);
    // Keep history size manageable
    if (this.history.length > this.maxHistory) {
      this.history = this.history.slice(-this.maxHistory);
    }
    // Remove from pending
    this.requests.delete(request.id);
  }

  /**
   * Clear old history entries
   * @param {number} olderThanMs - Clear entries older than this timestamp (ms since epoch)
   */
  clearOldHistory(olderThanMs) {
    this.history = this.history.filter((r) => r.createdAt > olderThanMs);
  }

  /**
   * Export approval data
   * @param {string} format - 'json' or 'csv'
   * @returns {string} Exported data
   */
  export(format = 'json') {
    const allRequests = [...this.history, ...this.requests.values()];

    if (format === 'csv') {
      const headers = ['ID', 'Operation', 'Status', 'Created At', 'Decided At', 'Reason'];
      const rows = allRequests.map((r) => [
        r.id,
        r.operation,
        r.status,
        new Date(r.createdAt).toISOString(),
        r.approvedAt || r.deniedAt ? new Date(r.approvedAt || r.deniedAt).toISOString() : '',
        r.denialReason || '',
      ]);
      return [headers, ...rows].map((row) => row.map((v) => `"${v}"`).join(',')).join('\n');
    }

    return JSON.stringify(allRequests, null, 2);
  }
}

export default ApprovalQueue;
