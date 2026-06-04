# TODO: Logging and Error Handling Improvements

## Items to Address (Lower Priority)

### Console Logs in Production
**Current State**: Security events logged via `console.log()`
**Location**: Multiple files (server.ts, protocol.ts, npcs.ts, etc.)
**Issue**: Production logs can be lost or ignored
**Recommendation**: 
- Implement Winston or Pino logging framework
- Use log levels (error, warn, info, debug)
- Send critical security events to monitoring service

### Error Categorization
**Current State**: All errors handled with `funct.dumpError(err)`
**Issue**: No distinction between expected vs critical errors
**Recommendation**:
- Add error levels
- Create custom error classes (UserError, SystemError, SecurityError)
- Track error rates in monitoring

### Memory Leak - Unclosed Intervals
**Status**: Partially addressed via timers.ts
**Action Needed**: Audit all `setInterval` and `setTimeout` calls
**Verify**: All intervals are cleared on user logout via `clearAllUserTimers`

These improvements should be part of a separate "Production Hardening" sprint.
