# Quick Start: Security Configuration

## ⚠️ REQUIRED BEFORE RUNNING SERVER

### 1. Generate Session Secret

Run this command to generate a secure session secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Create .env File

Create `servidor/.env` with the generated secret:

```bash
SESSION_SECRET=<paste-generated-secret-here>
MONGO_URL=mongodb://localhost:27017/aoweb
NODE_ENV=development
PORT=8080
```

### 3. Install Dependencies

```bash
cd servidor
pnpm install
# or: npm install
```

### 4. Start Server

```bash
pnpm run dev:servidor
```

## ✅ Security Features Active

- ✅ Rate limiting on all API routes
- ✅ Strict auth throttling (5 attempts/15min)
- ✅ WebSocket packet flood protection
- ✅ Input validation and sanitization
- ✅ Authorization checks on protected endpoints
- ✅ Secure session management
- ✅ ReDoS attack prevention
- ✅ NoSQL injection prevention

## 🔧 Configuration (Optional)

### Adjust Rate Limits

Edit `servidor/src/middleware/rateLimiter.ts`:

```typescript
// Change these values:
windowMs: 15 * 60 * 1000,  // Time window
max: 100,                   // Max requests
```

### Adjust WebSocket Limits

Edit `servidor/src/middleware/wsRateLimiter.ts`:

```typescript
MAX_PACKETS_PER_SECOND = 50;   // Normal limit
BAN_THRESHOLD = 200;           // Auto-ban threshold
BAN_DURATION_MS = 60000;       // Ban duration (ms)
```

## 📊 Monitoring

Watch for security events in console:

```
[WS-SECURITY] Client <id> rate limited
[WS-SECURITY] Client <id> temporarily banned
```

## 🚨 If Server Won't Start

### Error: "SESSION_SECRET environment variable is required"

**Solution**: Create `.env` file with SESSION_SECRET (see step 2 above)

### Error: "Cannot find module 'express-rate-limit'"

**Solution**: Run `pnpm install` or `npm install`

## 📖 More Information

- Full documentation: See `SECURITY.md`
- Implementation details: See `SECURITY_CHANGES_SUMMARY.md`
- Environment config: See `servidor/.env.example`
