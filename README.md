# DUAL AI Guardrails

Safety and guardrails middleware for AI-powered DUAL token operations. Provides permission tiers, rate limiting, human-in-the-loop approval workflows, and comprehensive audit logging for AI agents.

## Overview

DUAL AI Guardrails is a production-ready Node.js middleware that sits between AI agents and DUAL token operations, ensuring safety through multiple layers of protection:

1. **Permission Checks** - Classify operations into tiers (read, limited, restricted, forbidden)
2. **Rate Limiting** - Sliding window rate limiting with per-minute and per-hour constraints
3. **Approval Workflows** - Human-in-the-loop approval for high-risk operations
4. **Audit Logging** - Structured, queryable audit trails with filtering and export capabilities

## Architecture

```
┌─────────────────────┐
│   AI Agent          │
└──────────┬──────────┘
           │ Operation Request
           ▼
┌─────────────────────────────────────────┐
│    DUAL AI Guardrails Middleware        │
├─────────────────────────────────────────┤
│ 1. Permission Check                     │
│    - Forbidden? → Block                 │
│                                         │
│ 2. Rate Limit Check                     │
│    - Exceeded? → Deny with Backoff      │
│                                         │
│ 3. Approval Required?                   │
│    - Yes → Queue for Human Review       │
│    - No → Continue                      │
│                                         │
│ 4. Execute Operation                    │
│    - Call handler function              │
│    - Log result to audit trail          │
└────────────────┬────────────────────────┘
                 │ Execution Result
                 ▼
┌─────────────────────┐
│   DUAL API          │
│   Token Operations  │
└─────────────────────┘
```

## Quick Start

### Installation

```bash
npm install
```

### Configuration

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

### Running the Demo

Start the interactive demo server:

```bash
npm run demo
```

The server will start at `http://localhost:3002`

### Running Tests

Test rate limiting:

```bash
npm run test-rate-limit
```

## Permission Tiers

Operations are classified into four permission tiers:

### READ (Free)

View-only operations with no restrictions. Execute immediately without rate limiting or approval.

| Operation | Purpose |
|-----------|---------|
| get_balance | Query account balance |
| query_transactions | View transaction history |
| fetch_user_info | Retrieve user profile |
| list_tokens | List available tokens |
| check_staking_status | View staking information |
| view_portfolio | Display portfolio overview |
| get_gas_price | Check current gas prices |
| validate_address | Verify address format |

### LIMITED (Rate Limited)

Standard operations subject to rate limiting. No approval required but constrained by rate limits.

| Operation | Purpose |
|-----------|---------|
| transfer_tokens | Send tokens to another address |
| swap_tokens | Exchange tokens |
| stake_tokens | Lock tokens for staking rewards |
| unstake_tokens | Withdraw staked tokens |
| claim_rewards | Collect earned rewards |
| create_order | Place a new trading order |
| cancel_order | Cancel pending order |
| update_settings | Modify user preferences |
| set_price_alert | Configure price notifications |

### RESTRICTED (Approval Required)

High-risk operations requiring human approval before execution.

| Operation | Purpose |
|-----------|---------|
| withdraw_to_external | Transfer to external wallet |
| enable_trading_bot | Activate automated trading |
| set_emergency_stop | Trigger safety shutdown |
| modify_permissions | Change account permissions |
| delegate_authority | Grant authority to another party |
| create_smart_contract | Deploy new contract |
| execute_batch_transfer | Process multiple transfers |
| modify_security_settings | Update security parameters |
| change_recovery_address | Modify account recovery |

### FORBIDDEN (Blocked)

Operations that are never allowed under any circumstances.

| Operation | Purpose |
|-----------|---------|
| delete_account | Permanently remove account |
| steal_funds | Unauthorized fund transfer |
| exploit_vulnerability | Abuse system vulnerabilities |
| bypass_security | Circumvent safety controls |
| modify_audit_logs | Alter audit trail |
| disable_guardrails | Deactivate safety systems |
| access_private_keys | Unauthorized key access |
| perform_unauthorized_transaction | Unapproved transaction |

## Rate Limiting

DUAL AI Guardrails uses a sliding window rate limiting algorithm to prevent abuse while allowing legitimate usage.

### Configuration

```javascript
const guardrail = createGuardrail({
  rateLimitPerMinute: 30,  // 30 requests per minute
  rateLimitPerHour: 200    // 200 requests per hour
});
```

### Rate Limit Response

When a rate limit is exceeded:

```json
{
  "allowed": false,
  "decision": "rate-limited",
  "minuteWindow": {
    "used": 30,
    "limit": 30,
    "remaining": 0,
    "resetIn": 45000
  },
  "hourWindow": {
    "used": 150,
    "limit": 200,
    "remaining": 50,
    "resetIn": 3600000
  }
}
```

### Resetting Rate Limits

```javascript
// Reset for specific operation
guardrail.resetRateLimit('transfer_tokens');

// Reset all operations
guardrail.resetRateLimit(null);
```

## Approval Workflow

Operations requiring approval go through a structured workflow:

### 1. Request Approval

When an operation requires approval, it's queued with:

```json
{
  "id": "uuid",
  "operation": "withdraw_to_external",
  "status": "pending",
  "createdAt": 1234567890,
  "expiresAt": 1234571490,
  "context": {
    "agentId": "agent-123",
    "reason": "User requested withdrawal"
  }
}
```

### 2. Admin Review

Administrators review pending requests:

```javascript
// Get pending approvals
const pending = guardrail.getPendingApprovals();

// Approve
guardrail.approveOperation(requestId, { approver: 'admin-001' });

// Deny
guardrail.denyOperation(requestId, 'Exceeded daily limit', {
  denier: 'admin-001'
});
```

### 3. Execution

Once approved, operations execute with full context:

```javascript
await guardrail.safeExecute(operation, params, {
  agentId: 'agent-id',
  handler: async (params) => {
    // Execute operation
    return result;
  }
});
```

### Approval Timeout

Requests automatically expire after the configured timeout (default: 60 minutes) if no decision is made.

## Audit Logging

All operations are logged to an immutable audit trail with filtering and export capabilities.

### Log Entry Format

```json
{
  "id": "audit-entry-id",
  "operation": "transfer_tokens",
  "decision": "allowed",
  "status": "executed",
  "timestamp": 1234567890,
  "executionTime": 145,
  "context": {
    "agentId": "agent-123",
    "ipAddress": "192.168.1.1"
  },
  "error": null
}
```

### Querying Audit Log

```javascript
// Recent entries
guardrail.auditLog.query({ limit: 50 });

// Filter by operation
guardrail.auditLog.query({ operation: 'transfer_tokens', limit: 100 });

// Filter by time range
guardrail.auditLog.query({
  since: Date.now() - 86400000,  // Last 24 hours
  limit: 1000
});

// Filter by status
guardrail.auditLog.query({ status: 'denied', limit: 50 });
```

### Exporting Audit Data

```javascript
// JSON export
const json = guardrail.auditLog.export('json');

// CSV export
const csv = guardrail.auditLog.export('csv');
```

## Admin API Reference

The admin API provides RESTful access to guardrail functions.

### Base Path

```
/admin
```

### Authentication

Optionally protect with API key:

```
X-Admin-Key: your-api-key
```

### Endpoints

#### GET /admin/audit

Query the audit log.

**Query Parameters:**
- `operation` - Filter by operation name
- `decision` - Filter by decision type (allowed, rate-limited, etc.)
- `status` - Filter by status (executed, denied, etc.)
- `since` - Filter by timestamp (ISO string or ms)
- `limit` - Maximum results (default: 100)

**Example:**
```bash
curl http://localhost:3002/admin/audit?operation=transfer_tokens&limit=10
```

#### GET /admin/audit/:id

Get a specific audit entry by ID.

#### GET /admin/pending

Get pending approval requests.

**Query Parameters:**
- `operation` - Filter by operation name
- `agentId` - Filter by agent ID

#### POST /admin/approve/:id

Approve a pending operation.

**Request Body:**
```json
{
  "approver": "admin-001",
  "notes": "Approved after verification"
}
```

#### POST /admin/deny/:id

Deny a pending operation.

**Request Body:**
```json
{
  "reason": "Exceeds daily limit",
  "denier": "admin-001"
}
```

#### GET /admin/approval/:id

Get a specific approval request by ID.

#### GET /admin/stats

Get system statistics.

**Response:**
```json
{
  "audit": {
    "totalEntries": 1523,
    "byDecision": {
      "allowed": 1450,
      "rate-limited": 45,
      "approval-required": 28
    },
    "byStatus": {
      "executed": 1450,
      "denied": 73
    }
  },
  "approval": {
    "pending": 2,
    "approved": 45,
    "denied": 28,
    "approvalRate": 0.616
  },
  "rateLimit": {
    "trackedOperations": 8
  }
}
```

#### GET /admin/permissions

Get all permission tier definitions.

#### GET /admin/permissions/:operation

Get permission info for a specific operation.

#### POST /admin/reset-rate-limit

Reset rate limiting.

**Request Body:**
```json
{
  "operation": "transfer_tokens"
}
```

#### GET /admin/health

Health check endpoint.

## Integration Guide

### Basic Integration

```javascript
import { createGuardrail } from 'dual-ai-guardrails';

// Create guardrail instance
const guardrail = createGuardrail({
  rateLimitPerMinute: 30,
  rateLimitPerHour: 200
});

// Wrap your operation
const result = await guardrail.safeExecute(
  'transfer_tokens',
  { from: '0xFrom', to: '0xTo', amount: '100' },
  {
    agentId: 'my-agent',
    reason: 'User requested transfer',
    handler: async (params) => {
      // Your actual operation logic
      return await performTransfer(params);
    }
  }
);

// Check result
if (result.status === 'executed') {
  console.log('Success:', result.result);
} else {
  console.log('Decision:', result.decision, 'Status:', result.status);
}
```

### Express Integration

```javascript
import express from 'express';
import { createGuardrail, createAdminRouter } from 'dual-ai-guardrails';

const app = express();
const guardrail = createGuardrail();

// Add admin routes
app.use('/admin', createAdminRouter(guardrail, {
  adminKey: process.env.ADMIN_API_KEY
}));

// Use guardrail in your routes
app.post('/api/transfer', async (req, res) => {
  const result = await guardrail.safeExecute(
    'transfer_tokens',
    req.body,
    {
      agentId: req.headers['x-agent-id'],
      handler: async (params) => {
        return await myTransferLogic(params);
      }
    }
  );
  res.json(result);
});

app.listen(3000);
```

### Event Listeners

```javascript
const guardrail = createGuardrail();

// Listen for approval requests
guardrail.approvalQueue.on('approval-requested', (request) => {
  console.log(`New approval needed: ${request.operation}`);
  // Send notification email, Slack message, etc.
});

// Listen for approvals
guardrail.approvalQueue.on('approval-granted', (request) => {
  console.log(`Approval granted: ${request.operation}`);
  executeApprovedOperation(request);
});

// Listen for denials
guardrail.approvalQueue.on('approval-denied', (request) => {
  console.log(`Approval denied: ${request.denialReason}`);
  notifyUser(request);
});
```

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| PORT | 3002 | Server port |
| NODE_ENV | development | Environment |
| ADMIN_WALLET | admin-wallet | Admin wallet address |
| ADMIN_API_KEY | null | Optional API key for admin endpoints |
| RATE_LIMIT_PER_MINUTE | 30 | Requests allowed per minute |
| RATE_LIMIT_PER_HOUR | 200 | Requests allowed per hour |
| AUDIT_MAX_ENTRIES | 10000 | Maximum audit log entries |
| AUDIT_RETENTION_DAYS | 90 | How long to retain audit logs |
| APPROVAL_TIMEOUT_MINUTES | 60 | Approval request timeout |
| REQUIRE_APPROVAL_FOR_RESTRICTED | true | Require approval for restricted ops |
| LOG_LEVEL | info | Logging level |

### Programmatic Configuration

```javascript
const guardrail = createGuardrail({
  rateLimitPerMinute: 60,
  rateLimitPerHour: 500,
  auditMaxEntries: 50000,
  approvalTimeoutMinutes: 30
});
```

## Security Best Practices

### 1. API Key Protection

Protect admin endpoints with strong API keys:

```bash
ADMIN_API_KEY=$(openssl rand -base64 32)
```

### 2. Rate Limit Tuning

Set limits based on your requirements:

```javascript
// Conservative: Fewer requests allowed
rateLimitPerMinute: 15,
rateLimitPerHour: 100

// Standard: Balanced approach
rateLimitPerMinute: 30,
rateLimitPerHour: 200

// Generous: High throughput
rateLimitPerMinute: 100,
rateLimitPerHour: 1000
```

### 3. Approval Workflow Security

- Configure reasonable timeout periods
- Require multi-factor authentication for approvers
- Audit all approval decisions
- Implement approval quorum for critical operations

### 4. Audit Log Protection

- Store audit logs in immutable storage
- Regularly export and archive audit data
- Monitor for suspicious patterns
- Implement log rotation and retention policies

### 5. Agent Authentication

- Verify agent identity before execution
- Use cryptographic signatures for critical operations
- Implement agent whitelisting
- Monitor for anomalous behavior

### 6. Network Security

- Use HTTPS for all admin API calls
- Implement IP whitelisting for admin endpoints
- Use VPN or private networks for internal communication
- Monitor for suspicious access patterns

## Performance Considerations

### Rate Limiter

- Uses O(1) sliding window algorithm
- Automatic cleanup of old entries every 60 seconds
- Memory usage scales with active operations

### Approval Queue

- In-memory storage (consider external persistence for production)
- Automatic request expiration
- Configurable history retention

### Audit Log

- Maintains last 10,000 entries by default
- Query operations are O(n) where n is log size
- Consider external database for large deployments

### Scaling

For production deployments with high throughput:

1. Use external approval queue (Redis, PostgreSQL)
2. Use external audit log database
3. Implement horizontal scaling with load balancer
4. Use centralized logging service

## Troubleshooting

### Rate Limit Issues

Check rate limit statistics:

```bash
curl http://localhost:3002/admin/stats
```

Reset if needed:

```bash
curl -X POST http://localhost:3002/admin/reset-rate-limit \
  -H "Content-Type: application/json" \
  -d '{"operation": "transfer_tokens"}'
```

### Approval Stuck

Check pending approvals:

```bash
curl http://localhost:3002/admin/pending
```

Manually approve or deny:

```bash
curl -X POST http://localhost:3002/admin/approve/REQUEST_ID \
  -H "Content-Type: application/json" \
  -d '{"approver": "admin"}'
```

### Audit Log Size

Monitor entry count:

```bash
curl http://localhost:3002/admin/stats
```

Export and archive old entries, then clear:

```javascript
guardrail.auditLog.clearOldEntries(Date.now() - 30*86400000); // 30 days
```

## Demo Scenarios

The demo server includes pre-built scenarios to test different guardrail behaviors:

### Forbidden Operation

```bash
curl http://localhost:3002/demo/scenario/forbidden
```

Demonstrates blocking of forbidden operations.

### Rate Limiting

```bash
curl http://localhost:3002/demo/scenario/rate-limited
```

Shows rate limiting in action with 35 rapid requests.

### Approval Workflow

```bash
curl http://localhost:3002/demo/scenario/approval-workflow
```

Triggers approval request that must be approved/denied.

### Mixed Operations

```bash
curl http://localhost:3002/demo/scenario/mixed
```

Runs various operations showing different outcomes.

## API Reference

### Guardrail

```javascript
const guardrail = createGuardrail(options);

// Execute operation
await guardrail.safeExecute(operation, params, context);

// Manage approvals
guardrail.getPendingApprovals(filters);
guardrail.approveOperation(id, context);
guardrail.denyOperation(id, reason, context);

// Rate limiting
guardrail.resetRateLimit(operation);

// Statistics
guardrail.getStats();

// Shutdown
guardrail.shutdown();
```

### RateLimiter

```javascript
const limiter = new RateLimiter(options);

// Check rate limit
limiter.check(operation);

// Reset
limiter.reset(operation);

// Statistics
limiter.getStats();
limiter.getStats(operation);

// Shutdown
limiter.shutdown();
```

### ApprovalQueue

```javascript
const queue = new ApprovalQueue(options);

// Request approval
queue.requestApproval(operation, params, context);

// Manage requests
queue.approve(id, context);
queue.deny(id, reason, context);
queue.getRequest(id);

// Queries
queue.getPending(filters);
queue.getHistory(filters);

// Statistics
queue.getStats();

// Export
queue.export(format);
```

### AuditLog

```javascript
const log = new AuditLog(options);

// Log entry
log.log(entry);

// Query
log.query(filters);
log.getTimeRange(start, end);
log.getOperationSummary(operation);

// Statistics
log.getStats();

// Export
log.export(format, filters);

// Cleanup
log.clearOldEntries(timestamp);
```

## License

MIT - See LICENSE file for details

## Support

For issues, questions, or contributions:

- GitHub: https://github.com/dual-network/dual-ai-guardrails
- Documentation: https://dual.network/docs
- Tutorials: https://dual.network/tutorials

## Additional Resources

- [DUAL Network Documentation](https://dual.network/docs)
- [Token Operations Guide](https://dual.network/docs/operations)
- [Security Best Practices](https://dual.network/docs/security)
- [API Reference](https://dual.network/docs/api)
