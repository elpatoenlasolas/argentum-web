# Bugs and Issues Found in Argentum Online

## Analysis Date: 2026-06-04
This document lists bugs, logic issues, and potential problems found through code review and gameplay logic analysis.

---

## 🔴 CRITICAL BUGS

### 1. **NPC Respawn Infinite Loop**
**Location:** `servidor/src/npcs.ts:103`
```typescript
if (posNewNpc.posNewX === -1 || posNewNpc.posNewY === -1) {
  // No respawnea, reintentará en el próximo ciclo
  setTimeout(() => this.muereNpc(idNpc), 5000);
  return;
}
```
**Issue:** If `respawnNpc()` consistently fails to find a valid position, `muereNpc` will recursively call itself infinitely every 5 seconds, creating a memory leak and potentially thousands of pending timeouts.

**Impact:** Server memory leak, performance degradation
**Fix:** Add retry counter and max attempts:
```typescript
if (!npc.respawnRetries) npc.respawnRetries = 0;
if (npc.respawnRetries >= 10) {
  console.error(`[NPC] ${npc.nameCharacter} failed to respawn after 10 attempts`);
  delete vars.npcs[idNpc];
  return;
}
npc.respawnRetries++;
setTimeout(() => this.muereNpc(idNpc), 5000);
```

---

### 2. **Race Condition in Map Tile Assignment**
**Location:** `servidor/src/login.ts:236`, `servidor/src/npcs.ts:88-114`
```typescript
vars.mapData[pj.map][pj.pos.y][pj.pos.x].id = ws.id;
```
**Issue:** Multiple simultaneous logins or NPC spawns can overwrite each other's map positions. No atomic check-and-set operation.

**Impact:** Characters can spawn on top of each other, causing collision bugs
**Scenario:**
1. Player A logs in at (50, 50)
2. Player B logs in simultaneously at (50, 50)
3. Both get assigned the same tile
4. Last writer wins, first player becomes "invisible" on map

**Fix:** Implement atomic getFreeSpace with proper locking or use the existing collision check more robustly.

---

### 3. **User ID Type Mismatch After Security Fix**
**Location:** Multiple files (login.ts:95, socket.ts, game.ts)
**Issue:** After changing from `number` to `string` IDs for security, some comparisons and map lookups may fail:
```typescript
// Old code expects number
const id = tileSelected.id; // This is now a string
if (id === ws.id) // Works
// But database queries might break:
vars.mapData[user.map][user.pos.y][user.pos.x].id = ws.id; // string stored
// Later code:
const tileId = mapData[y][x].id; // Gets string
const char = vars.personajes[tileId]; // Lookup works
// But type annotations say number:
id: '' as string | number, // Confusing!
```

**Impact:** Potential lookup failures, type confusion bugs
**Fix:** Ensure all ID-related code consistently uses strings. Update type definitions.

---

## 🟠 HIGH SEVERITY BUGS

### 4. **Attack Cooldown Bypass**
**Location:** `servidor/src/protocol.ts:832-834`
```typescript
const MELEE_COOLDOWN_MS = 600;
if (+Date.now() - user.hitTimer < MELEE_COOLDOWN_MS) return;
user.hitTimer = +Date.now();
```
**Issue:** The cooldown check happens AFTER the check passes, meaning on first attack `user.hitTimer` is undefined, so `+Date.now() - undefined = NaN < 600 = false`, allowing instant first hit.

**Impact:** Players can double-hit on first attack
**Fix:**
```typescript
if (!user.hitTimer) user.hitTimer = 0;
if (+Date.now() - user.hitTimer < MELEE_COOLDOWN_MS) return;
user.hitTimer = +Date.now();
```

---

### 5. **NPC Stuck Detection False Positives**
**Location:** `servidor/src/npcs.ts:216-235`
```typescript
if (npc.pos.x === prevX && npc.pos.y === prevY) {
  npc.stuckTicks = (npc.stuckTicks || 0) + 1;
  if (npc.stuckTicks >= 2) {
    // Try random directions
```
**Issue:** `stuckTicks` increments every tick (600ms from server.ts:95-102), but only checks after 2 ticks = 1.2 seconds. NPCs will frequently trigger "unstuck" logic even when legitimately blocked, causing erratic movement.

**Impact:** NPCs appear glitchy, moving randomly when blocked
**Fix:** Increase threshold to 5+ ticks or add proper pathfinding

---

### 6. **Item Duplication via Race Condition**
**Location:** `servidor/src/protocol.ts:86-99` (depositBoveda)
```typescript
let freeSlot: number | null = null;
for (let s = 1; s <= MAX_BOVEDA_SLOTS; s++) { 
  if (!user.boveda[s]) { freeSlot = s; break; }
}
// ... later ...
user.boveda[freeSlot] = { idItem: item.idItem, cant: qty };
```
**Issue:** If client sends two `depositBoveda` packets rapidly for the same item:
1. First packet: finds freeSlot = 1, starts processing
2. Second packet: finds freeSlot = 1 (not yet filled), starts processing
3. Both deposit the item, but only one is removed from inventory

**Impact:** Item duplication exploit
**Fix:** Add transaction lock or check again before final deposit:
```typescript
if (user.boveda[freeSlot]) {
  handleProtocol.console('La bóveda está llena.', 'white', 1, 0, ws);
  return;
}
```

---

### 7. **Missing Map Bounds Check on NPC Attack**
**Location:** `servidor/src/npcs.ts:204-210`
```typescript
const spellDist = Math.max(Math.abs(user.pos.x - npc.pos.x), Math.abs(user.pos.y - npc.pos.y));
if (npc.spells && npc.spells.length > 0 && spellDist <= 6 && +Date.now() > npc.cooldownSpell && funct.randomIntFromInterval(1, 3) === 1) {
```
**Issue:** No check if user or NPC is actually on a valid map position. If a player teleports or disconnects during attack calculation, `user.pos` could be undefined.

**Impact:** Server crash with "Cannot read property 'x' of undefined"
**Fix:** Add null checks for user.pos and npc.pos

---

### 8. **Death Exploit - Inventory Manipulation**
**Location:** `servidor/src/protocol.ts:389-395`
```typescript
if (user.dead) { 
  handleProtocol.console('Los muertos no pueden equipar items.', 'white', 0, 0, ws); 
  return; 
}
```
**Issue:** Dead players cannot equip items, but CAN unequip them (the check only blocks equipping). This allows dead players to drop valuable equipped items for a friend to pick up, bypassing death penalties.

**Impact:** Death penalty bypass exploit
**Fix:** Block ALL equipment changes when dead

---

## 🟡 MEDIUM SEVERITY BUGS

### 9. **Inconsistent Direction Logic**
**Location:** `servidor/src/npcs.ts:126-141`
```typescript
findDirection(posNpc: { x: number; y: number }, posUser: { x: number; y: number }): number {
  const X = Math.sign(posNpc.x - posUser.x);
  const Y = Math.sign(posNpc.y - posUser.y);
  if (X == -1 && Y == 1) return v.direcciones.up;
  if (X == 1 && Y == 1) return v.direcciones.left;
  if (X == 1 && Y == -1) return v.direcciones.left;
  if (X == -1 && Y == -1) return v.direcciones.down;
```
**Issue:** Diagonal movement logic is incorrect:
- X=1, Y=1 should move UP-LEFT, but returns only LEFT
- X=1, Y=-1 should move DOWN-LEFT, but returns only LEFT
- Missing proper diagonal handling

**Impact:** NPCs move inefficiently, getting stuck on corners
**Fix:** Properly handle diagonals or choose primary axis

---

### 10. **Magic Number Proliferation**
**Locations:** Throughout codebase
```typescript
if (pjSelected.privileges == 1 || pjSelected.privileges == 2)
if (user.idGenero !== v.genero.mujer)
if (obj.objType == v.objType.armaduras)
```
**Issue:** Hardcoded magic numbers (1, 2) mixed with constants (v.genero.mujer). Inconsistent use makes code hard to maintain.

**Impact:** Maintenance difficulty, potential bugs when values change
**Fix:** Define ALL magic numbers as constants:
```typescript
const PRIVILEGE = { ADMIN: 1, GM: 2, PLAYER: 0 };
```

---

### 11. **Cooldown Stored as Number, Compared as Date**
**Location:** `servidor/src/npcs.ts:199-200`
```typescript
if (+Date.now() - npc.cooldownParalizado < v.cooldownParalisisNpc) return;
```
**Issue:** `npc.cooldownParalizado` is initialized to 0 (a number), but used as a timestamp. First comparison: `Date.now() - 0 < 2000` = always false for first ~2 seconds of server life.

**Impact:** NPCs can't attack for first 2 seconds after spawn
**Fix:** Initialize to `Date.now()` instead of 0

---

### 12. **Pathfinding Never Resets**
**Location:** `servidor/src/npcs.ts:170-210`
```typescript
npcAttackUser(idNpc: string) {
  // ...
  if (!this.isUserAttackable(idUser, idNpc)) {
    const direction = this.findDirection(npc.pos, user.pos) || npc.heading;
    this.moveNpc(idNpc, direction);
```
**Issue:** The code mentions `npc.rute` (route/path) in server.ts:98, but never clears it when target moves or dies. NPCs will follow stale paths.

**Impact:** NPCs chase ghosts or walk into walls
**Fix:** Clear `npc.rute` when target becomes invalid

---

## 🔵 LOW SEVERITY / QUALITY ISSUES

### 13. **Unsafe parseInt with No Radix**
**Location:** Multiple files
```typescript
dmg = parseInt(String(funct.randomIntFromInterval(npc.minHit || 1, npc.maxHit || 1)));
```
**Issue:** `parseInt()` without radix can misinterpret numbers starting with 0 as octal in some JS engines.

**Impact:** Rare damage calculation bugs
**Fix:** Always use `parseInt(str, 10)` or better yet, `Math.floor()`

---

### 14. **Console Logs in Production**
**Location:** Multiple files
```typescript
console.log(`[ALERT|ATTACK | ...`)
```
**Issue:** Production-level alerting done via console.log, which can be lost or ignored.

**Impact:** Security events not properly tracked
**Fix:** Use proper logging framework (Winston, Pino) with log levels

---

### 15. **Memory Leak - Timers Not Cleared**
**Location:** `servidor/src/game.ts:195-200`
```typescript
const interval = setInterval(() => {
  // ... hogar teleport countdown
}, 1000);
```
**Issue:** If player logs out during `/hogar` countdown, interval is never cleared (unless `clearAllUserTimers` catches it).

**Impact:** Memory leak, wasted CPU
**Fix:** Store interval IDs and clear on logout (already partially done in timers.ts, verify completeness)

---

### 16. **Inconsistent Error Handling**
**Location:** Throughout codebase
```typescript
} catch (err) { funct.dumpError(err); }
```
**Issue:** All errors are dumped but not properly categorized. No distinction between expected errors (user offline) vs critical errors (database failure).

**Impact:** Hard to diagnose production issues
**Fix:** Add error levels, use structured logging

---

### 17. **Missing Validation on Map Transitions**
**Location:** Nowhere explicitly checked
**Issue:** When players transition between maps, there's no validation that:
- Destination map exists
- Destination tile is valid
- Tile is not blocked

**Impact:** Players can get stuck in walls or crash server
**Fix:** Add validation in teleport/transition logic

---

### 18. **EXP Formula Missing**
**Location:** Multiple references to `expNextLevel` but no calculation visible
```typescript
personaje.expNextLevel = 1988; // Hardcoded fallback
```
**Issue:** Experience curve formula is not visible in codebase. Level-up logic likely incomplete.

**Impact:** Progression may be broken for levels > 1
**Status:** Needs verification - might be in a separate file

---

## ⚠️ LOGIC ISSUES & GAME DESIGN BUGS

### 19. **Safe Zone Detection Race Condition**
**Location:** `servidor/src/game.ts:47-54`
```typescript
isSafeZone(map: number, x: number, y: number) {
  const tile = (vars.mapa as any)[map]?.[y]?.[x];
  return this.MAPAS_SEGUROS.has(map) || (!!tile && tile.trigger === 6);
}
```
**Issue:** Uses `vars.mapa` (raw map data) instead of `vars.mapData` (loaded map state). These may be out of sync during initialization.

**Impact:** Safe zones not recognized, players killed in safe areas
**Fix:** Use consistent map reference

---

### 20. **Privilege Check Duplication**
**Location:** Throughout codebase (30+ instances)
```typescript
if (user.privileges === 1 || user.privileges === 2)
```
**Issue:** Repeated privilege checks without centralized function. If privilege system changes (e.g., add level 3), requires 30+ edits.

**Impact:** Maintenance nightmare
**Fix:** Create `isGM(user)` helper function

---

### 21. **Attack Range Not Validated**
**Location:** `servidor/src/protocol.ts:850`
```typescript
if (Math.abs(pjSelected.pos.x - user.pos.x) + Math.abs(pjSelected.pos.y - user.pos.y) > 1) return;
```
**Issue:** Uses Manhattan distance for melee (x + y), but max distance check `> 1` means diagonal attacks are rejected (distance = 2). However, heading check in line 840-845 only allows cardinal directions, so diagonals are already impossible.

**Impact:** Confusing - code suggests diagonals are possible but they're not
**Fix:** Clarify intent or add diagonal support

---

### 22. **NPC Gold Drop Not Validated**
**Location:** `servidor/src/npcs.ts` (muereNpc function)
**Issue:** When NPC dies, gold is dropped but no check if `npc.gold > 0` or if value is reasonable.

**Impact:** Could drop negative gold or NaN
**Fix:** Validate gold amount before drop

---

## 📊 SUMMARY

| Severity | Count |
|----------|-------|
| Critical | 3 |
| High | 5 |
| Medium | 6 |
| Low | 7 |
| **Total** | **21** |

---

## 🔧 RECOMMENDED FIXES PRIORITY

### Immediate (This Week)
1. Fix NPC respawn infinite loop (#1)
2. Fix attack cooldown bypass (#4)
3. Fix item duplication exploit (#6)
4. Add user ID type consistency (#3)

### Short Term (This Month)
5. Fix race condition in map tiles (#2)
6. Fix death exploit - inventory manipulation (#8)
7. Add missing map bounds checks (#7)
8. Fix NPC stuck detection (#5)

### Long Term (Next Quarter)
- Refactor privilege system (#20)
- Implement proper logging framework (#14, #16)
- Add comprehensive input validation (#17)
- Review and fix all cooldown initializations (#11)

---

## 🧪 TESTING RECOMMENDATIONS

1. **Load Testing**: Spawn 100 NPCs in same area, verify no infinite loops
2. **Exploit Testing**: Attempt item duplication with rapid packet sending
3. **Stress Testing**: Have 10 players login simultaneously to same tile
4. **Edge Case Testing**: Kill NPC while player is disconnecting
5. **Timing Attack**: Send 20 attack packets in 1 second, verify cooldowns work

---

**Report compiled through static code analysis**
**Next step**: Manual gameplay testing to verify behavioral bugs
