/**
 * Structured audit logging for DUAL operations
 * Tracks all operations with decisions, status, and metadata
 */

/**
 * Audit log for tracking operation decisions and execution
 */
export class AuditLog {
  /**
   * Initialize audit log
   * @param {Object} options - Configuration options
   * @param {number} options.maxEntries - Maximum entries to keep (default: 10000)
   */
  constructor(options = {}) {
    this.maxEntries = options.maxEntries || 10000;
    this.entries = [];
  }

  /**
   * Log an operation to the audit trail
   * @param {Object} entry - Log entry with operation details
   * @param {string} entry.id - Unique entry ID
   * @param {string} entry.operation - Operation name
   * @param {string} entry.decision - Decision (allowed, rate-limited, approval-required, forbidden)
   * @param {string} entry.status - Execution status (pending, executed, failed, denied)
   * @param {Object} entry.context - Additional context
   * @param {number} entry.timestamp - Entry timestamp (ms since epoch)
   * @returns {Object} The logged entry
   */
  log(entry) {
    const logEntry = {
      id: entry.id || this.generateId(),
      operation: entry.operation,
      decision: entry.decision,
      status: entry.status,
      timestamp: entry.timestamp || Date.now(),
      context: entry.context || {},
      executionTime: entry.executionTime || null,
      error: entry.error || null,
    };

    this.entries.push(logEntry);

    // Maintain max size
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(-this.maxEntries);
    }

    return logEntry;
  }

  /**
   * Query audit log with filtering
   * @param {Object} filters - Filter criteria
   * @param {string} filters.operation - Filter by operation name
   * @param {string} filters.decision - Filter by decision type
   * @param {string} filters.status - Filter by status
   * @param {number} filters.since - Filter by timestamp (ms since epoch)
   * @param {number} filters.until - Filter by timestamp (ms since epoch)
   * @param {number} filters.limit - Limit results (default: 100)
   * @returns {Array<Object>} Matching entries
   */
  query(filters = {}) {
    let results = [...this.entries];

    if (filters.operation) {
      results = results.filter((e) => e.operation === filters.operation);
    }

    if (filters.decision) {
      results = results.filter((e) => e.decision === filters.decision);
    }

    if (filters.status) {
      results = results.filter((e) => e.status === filters.status);
    }

    if (filters.since) {
      results = results.filter((e) => e.timestamp >= filters.since);
    }

    if (filters.until) {
      results = results.filter((e) => e.timestamp <= filters.until);
    }

    // Return newest first
    results = results.reverse();

    const limit = filters.limit || 100;
    return results.slice(0, limit);
  }

  /**
   * Get statistics about logged operations
   * @returns {Object} Statistics summary
   */
  getStats() {
    const stats = {
      totalEntries: this.entries.length,
      byDecision: {},
      byStatus: {},
      byOperation: {},
      avgExecutionTime: 0,
    };

    let totalExecutionTime = 0;
    let executedCount = 0;

    for (const entry of this.entries) {
      // Count by decision
      stats.byDecision[entry.decision] = (stats.byDecision[entry.decision] || 0) + 1;

      // Count by status
      stats.byStatus[entry.status] = (stats.byStatus[entry.status] || 0) + 1;

      // Count by operation
      stats.byOperation[entry.operation] = (stats.byOperation[entry.operation] || 0) + 1;

      // Track execution time
      if (entry.executionTime) {
        totalExecutionTime += entry.executionTime;
        executedCount++;
      }
    }

    stats.avgExecutionTime = executedCount > 0 ? totalExecutionTime / executedCount : 0;

    return stats;
  }

  /**
   * Export audit log to JSON or CSV format
   * @param {string} format - 'json' or 'csv'
   * @param {Object} filters - Optional filters to apply before export
   * @returns {string} Exported data
   */
  export(format = 'json', filters = {}) {
    const data = this.query(filters);

    if (format === 'csv') {
      const headers = [
        'ID',
        'Operation',
        'Decision',
        'Status',
        'Timestamp',
        'Execution Time (ms)',
        'Agent ID',
        'Error',
      ];
      const rows = data.map((entry) => [
        entry.id,
        entry.operation,
        entry.decision,
        entry.status,
        new Date(entry.timestamp).toISOString(),
        entry.executionTime || '',
        entry.context.agentId || '',
        entry.error || '',
      ]);

      return [headers, ...rows].map((row) => row.map((v) => `"${v}"`).join(',')).join('\n');
    }

    return JSON.stringify(data, null, 2);
  }

  /**
   * Get entries for a specific time range
   * @param {number} startTime - Start timestamp (ms since epoch)
   * @param {number} endTime - End timestamp (ms since epoch)
   * @returns {Array<Object>} Matching entries
   */
  getTimeRange(startTime, endTime) {
    return this.entries.filter((e) => e.timestamp >= startTime && e.timestamp <= endTime);
  }

  /**
   * Get summary for a specific operation
   * @param {string} operation - Operation name
   * @returns {Object} Summary statistics
   */
  getOperationSummary(operation) {
    const operationEntries = this.entries.filter((e) => e.operation === operation);

    return {
      operation,
      totalRequests: operationEntries.length,
      byDecision: operationEntries.reduce((acc, e) => {
        acc[e.decision] = (acc[e.decision] || 0) + 1;
        return acc;
      }, {}),
      byStatus: operationEntries.reduce((acc, e) => {
        acc[e.status] = (acc[e.status] || 0) + 1;
        return acc;
      }, {}),
      avgExecutionTime:
        operationEntries.reduce((sum, e) => sum + (e.executionTime || 0), 0) /
          operationEntries.filter((e) => e.executionTime).length || 0,
    };
  }

  /**
   * Clear old entries older than specified timestamp
   * @param {number} olderThanMs - Clear entries older than this timestamp
   */
  clearOldEntries(olderThanMs) {
    this.entries = this.entries.filter((e) => e.timestamp > olderThanMs);
  }

  /**
   * Generate unique ID for audit entry
   * @private
   */
  generateId() {
    return `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get total number of entries
   * @returns {number}
   */
  getEntryCount() {
    return this.entries.length;
  }
}

export default AuditLog;
