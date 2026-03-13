/**
 * Configuration management for DUAL AI Guardrails
 * Loads configuration from environment variables with sensible defaults
 */

import dotenv from 'dotenv';

dotenv.config();

const config = {
  // Server configuration
  port: parseInt(process.env.PORT || '3002', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  // Admin security
  adminWallet: process.env.ADMIN_WALLET || 'admin-wallet-address',
  adminApiKey: process.env.ADMIN_API_KEY || null,

  // Rate limiting
  rateLimitPerMinute: parseInt(process.env.RATE_LIMIT_PER_MINUTE || '30', 10),
  rateLimitPerHour: parseInt(process.env.RATE_LIMIT_PER_HOUR || '200', 10),

  // Audit logging
  auditMaxEntries: parseInt(process.env.AUDIT_MAX_ENTRIES || '10000', 10),
  auditRetentionDays: parseInt(process.env.AUDIT_RETENTION_DAYS || '90', 10),

  // Logging
  logLevel: process.env.LOG_LEVEL || 'info',

  // Approval workflow
  approvalTimeoutMinutes: parseInt(process.env.APPROVAL_TIMEOUT_MINUTES || '60', 10),
  requireApprovalForRestricted: process.env.REQUIRE_APPROVAL_FOR_RESTRICTED !== 'false',
};

/**
 * Validate configuration
 * @throws {Error} if required config is missing or invalid
 */
export function validateConfig() {
  if (config.port < 1 || config.port > 65535) {
    throw new Error('PORT must be a valid port number');
  }
  if (config.rateLimitPerMinute < 1) {
    throw new Error('RATE_LIMIT_PER_MINUTE must be at least 1');
  }
  if (config.rateLimitPerHour < 1) {
    throw new Error('RATE_LIMIT_PER_HOUR must be at least 1');
  }
  if (config.auditMaxEntries < 100) {
    throw new Error('AUDIT_MAX_ENTRIES should be at least 100');
  }
}

export default config;
