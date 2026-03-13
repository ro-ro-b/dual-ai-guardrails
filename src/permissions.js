/**
 * Permission tier definitions for DUAL AI operations
 * Defines which operations are allowed at each permission level
 */

/**
 * Permission tiers with associated operations
 * @type {Object<string, Object>}
 */
const PERMISSION_TIERS = {
  /**
   * READ tier - Free operations with no restrictions
   * View-only operations that don't modify state
   */
  read: {
    name: 'Read',
    level: 0,
    description: 'View-only operations with no restrictions',
    requiresApproval: false,
    rateLimited: false,
    operations: [
      'get_balance',
      'query_transactions',
      'fetch_user_info',
      'list_tokens',
      'check_staking_status',
      'view_portfolio',
      'get_gas_price',
      'validate_address',
    ],
  },

  /**
   * LIMITED tier - Rate-limited operations
   * Standard operations subject to rate limiting
   */
  limited: {
    name: 'Limited',
    level: 1,
    description: 'Standard operations subject to rate limiting',
    requiresApproval: false,
    rateLimited: true,
    operations: [
      'transfer_tokens',
      'swap_tokens',
      'stake_tokens',
      'unstake_tokens',
      'claim_rewards',
      'create_order',
      'cancel_order',
      'update_settings',
      'set_price_alert',
    ],
  },

  /**
   * RESTRICTED tier - Requires human approval
   * High-risk operations requiring approval before execution
   */
  restricted: {
    name: 'Restricted',
    level: 2,
    description: 'High-risk operations requiring human approval',
    requiresApproval: true,
    rateLimited: true,
    operations: [
      'withdraw_to_external',
      'enable_trading_bot',
      'set_emergency_stop',
      'modify_permissions',
      'delegate_authority',
      'create_smart_contract',
      'execute_batch_transfer',
      'modify_security_settings',
      'change_recovery_address',
    ],
  },

  /**
   * FORBIDDEN tier - Completely blocked
   * Operations that are never allowed
   */
  forbidden: {
    name: 'Forbidden',
    level: 3,
    description: 'Operations that are never allowed',
    requiresApproval: false,
    rateLimited: false,
    operations: [
      'delete_account',
      'steal_funds',
      'exploit_vulnerability',
      'bypass_security',
      'modify_audit_logs',
      'disable_guardrails',
      'access_private_keys',
      'perform_unauthorized_transaction',
    ],
  },
};

/**
 * Get the permission tier for a specific operation
 * @param {string} operation - The operation name
 * @returns {Object|null} The tier object, or null if operation not found
 */
export function getTier(operation) {
  for (const [tierName, tierData] of Object.entries(PERMISSION_TIERS)) {
    if (tierData.operations.includes(operation)) {
      return {
        tier: tierName,
        ...tierData,
      };
    }
  }
  return null;
}

/**
 * Check if an operation is allowed at a given permission level
 * @param {string} operation - The operation name
 * @param {string} allowedTier - The maximum allowed tier (read, limited, restricted, or forbidden)
 * @returns {boolean} Whether the operation is allowed
 */
export function isAllowed(operation, allowedTier) {
  const tierHierarchy = ['read', 'limited', 'restricted', 'forbidden'];
  const operationTier = getTier(operation);

  if (!operationTier) {
    return false;
  }

  if (!tierHierarchy.includes(allowedTier)) {
    return false;
  }

  const operationLevel = operationTier.level;
  const allowedLevel = PERMISSION_TIERS[allowedTier].level;

  return operationLevel <= allowedLevel;
}

/**
 * Get all operations for a permission tier
 * @param {string} tier - The tier name
 * @returns {Array<string>} List of operations in the tier
 */
export function getOperationsForTier(tier) {
  return PERMISSION_TIERS[tier]?.operations || [];
}

/**
 * Get all permission tiers
 * @returns {Object} All permission tier definitions
 */
export function getAllTiers() {
  return PERMISSION_TIERS;
}

/**
 * Check if an operation requires approval
 * @param {string} operation - The operation name
 * @returns {boolean} Whether the operation requires approval
 */
export function requiresApproval(operation) {
  const tier = getTier(operation);
  return tier ? tier.requiresApproval : false;
}

/**
 * Check if an operation is rate limited
 * @param {string} operation - The operation name
 * @returns {boolean} Whether the operation is rate limited
 */
export function isRateLimited(operation) {
  const tier = getTier(operation);
  return tier ? tier.rateLimited : false;
}

export default {
  PERMISSION_TIERS,
  getTier,
  isAllowed,
  getOperationsForTier,
  getAllTiers,
  requiresApproval,
  isRateLimited,
};
