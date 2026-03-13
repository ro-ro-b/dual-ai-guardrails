/**
 * Sliding window rate limiter for DUAL operations
 * Implements per-minute and per-hour rate limiting with automatic cleanup
 */

/**
 * Rate limiter using sliding window algorithm
 */
export class RateLimiter {
  /**
   * Initialize rate limiter
   * @param {Object} options - Configuration options
   * @param {number} options.perMinute - Requests allowed per minute (default: 30)
   * @param {number} options.perHour - Requests allowed per hour (default: 200)
   * @param {number} options.cleanupIntervalMs - How often to cleanup old entries (default: 60000)
   */
  constructor(options = {}) {
    this.perMinute = options.perMinute || 30;
    this.perHour = options.perHour || 200;
    this.cleanupIntervalMs = options.cleanupIntervalMs || 60000;

    // Store of operation timestamps: { 'operation-name': [timestamp1, timestamp2, ...] }
    this.windowData = new Map();

    // Start cleanup interval
    this.cleanupInterval = setInterval(() => this.cleanup(), this.cleanupIntervalMs);
  }

  /**
   * Check if an operation is allowed under rate limits
   * @param {string} operation - The operation name
   * @returns {Object} Result object with allowed, remaining, resetTime, window
   */
  check(operation) {
    const now = Date.now();
    const oneMinuteAgo = now - 60000;
    const oneHourAgo = now - 3600000;

    // Initialize if needed
    if (!this.windowData.has(operation)) {
      this.windowData.set(operation, []);
    }

    const timestamps = this.windowData.get(operation);

    // Remove old entries outside our windows
    const relevantTimestamps = timestamps.filter((ts) => ts > oneHourAgo);
    this.windowData.set(operation, relevantTimestamps);

    // Count requests in different windows
    const minCount = relevantTimestamps.filter((ts) => ts > oneMinuteAgo).length;
    const hourCount = relevantTimestamps.length;

    // Check limits
    const minuteAllowed = minCount < this.perMinute;
    const hourAllowed = hourCount < this.perHour;
    const allowed = minuteAllowed && hourAllowed;

    if (allowed) {
      relevantTimestamps.push(now);
    }

    // Calculate reset times
    const oldestMinuteTimestamp = relevantTimestamps.find((ts) => ts > oneMinuteAgo);
    const minuteResetTime = oldestMinuteTimestamp ? oldestMinuteTimestamp + 60000 : now + 60000;

    const oldestHourTimestamp = relevantTimestamps[0];
    const hourResetTime = oldestHourTimestamp ? oldestHourTimestamp + 3600000 : now + 3600000;

    return {
      allowed,
      minuteWindow: {
        used: minCount,
        limit: this.perMinute,
        remaining: Math.max(0, this.perMinute - minCount),
        resetAt: minuteResetTime,
        resetIn: Math.max(0, minuteResetTime - now),
      },
      hourWindow: {
        used: hourCount,
        limit: this.perHour,
        remaining: Math.max(0, this.perHour - hourCount),
        resetAt: hourResetTime,
        resetIn: Math.max(0, hourResetTime - now),
      },
      timestamp: now,
    };
  }

  /**
   * Manually reset rate limit for an operation
   * @param {string} operation - The operation name (or null to reset all)
   */
  reset(operation) {
    if (operation === null || operation === undefined) {
      this.windowData.clear();
    } else {
      this.windowData.delete(operation);
    }
  }

  /**
   * Get statistics for all operations
   * @returns {Array<Object>} Array of stats for each operation
   */
  getStats() {
    const now = Date.now();
    const stats = [];

    for (const [operation, timestamps] of this.windowData.entries()) {
      const oneMinuteAgo = now - 60000;
      const oneHourAgo = now - 3600000;

      const minCount = timestamps.filter((ts) => ts > oneMinuteAgo).length;
      const hourCount = timestamps.filter((ts) => ts > oneHourAgo).length;

      stats.push({
        operation,
        minuteCount: minCount,
        minuteLimit: this.perMinute,
        hourCount: hourCount,
        hourLimit: this.perHour,
        totalRequests: timestamps.length,
      });
    }

    return stats.sort((a, b) => b.totalRequests - a.totalRequests);
  }

  /**
   * Get statistics for a specific operation
   * @param {string} operation - The operation name
   * @returns {Object|null} Stats for the operation or null if not found
   */
  getStats(operation) {
    const stats = this.getStats();
    return stats.find((s) => s.operation === operation) || null;
  }

  /**
   * Clean up old entries outside all windows
   * @private
   */
  cleanup() {
    const now = Date.now();
    const oneHourAgo = now - 3600000;

    for (const [operation, timestamps] of this.windowData.entries()) {
      const filtered = timestamps.filter((ts) => ts > oneHourAgo);
      if (filtered.length === 0) {
        this.windowData.delete(operation);
      } else {
        this.windowData.set(operation, filtered);
      }
    }
  }

  /**
   * Shutdown rate limiter and cleanup
   */
  shutdown() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }

  /**
   * Get the total number of tracked operations
   * @returns {number}
   */
  getTrackedOperations() {
    return this.windowData.size;
  }
}

export default RateLimiter;
