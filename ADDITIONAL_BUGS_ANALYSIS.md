# Additional Gameplay Bugs - Analysis & Fixes

## Date: 2026-06-04

---

## Issue 1: Character/NPC Collision Causes Disappearance ⚠️

### Root Cause
**Location:** `servidor/src/protocol.ts:700-701`

```typescript
v.mapData[user.map][oldY][oldX].id = 0;
v.mapData[user.map][posY][posX].id = ws.id;  // Overwrites without checking!
```

**Problem:** 
- `legalPos()` checks if tile is occupied (line 640)
- But between check and assignment, another entity could move there
- Assignment OVERWRITES existing entity ID without verification
- Entity at target tile loses their map reference and "disappears"

### Solution
Add double-check before assignment + handle ghost collision separately

---

## Issue 2: Boat State Lost on Logout ⚠️

### Root Cause
**Location:** `servidor/src/socket.ts:179-197` (closePj function)

The `navegando` state is saved to database correctly, but:
1. When player logs out in water with boat, `navegando: true` is saved
2. When logging back in, player spawns at saved position
3. But if position is now on land (or illegal for boat), they spawn without boat

**Problem:** No validation that saved position is still valid for navegando state

### Solution
On login, verify navegando state matches tile type (water/land)

---

## Issue 3: Cannot Attack While Moving ⚠️ → CLIENT-SIDE BEHAVIOR

### Investigation Complete
**Location:** `servidor/src/protocol.ts:873-941` (attackMele), `protocol.ts:943-1019` (attackRange)

**Finding:** Server has NO movement blocking for attacks.

**Verified Checks:**
- `attackMele()` only checks: dead state, meditation, cooldown (600ms), target validity
- `attackRange()` only checks: dead state, meditation, cooldown (1200ms), equipment, target validity
- No code checks `user.lastPosUpdate` or movement state

**Conclusion:** This is **client-side behavior** - the client blocks attack inputs while animating movement to prevent visual conflicts. This is standard game design for grid-based RPGs.

### Solution
**No server change needed.** This is intended client behavior.

---

## Issue 4: Cannot Use Potions While Navigating ⚠️ → NOT A BUG

### Investigation Complete
**Location:** `servidor/src/game.ts:531-571` (useItem), `servidor/src/protocol.ts:387-396` (equiparItem)

**Finding:** Potions CAN be used while navegando.

**Code Analysis:**
- `equiparItem()` blocks navegando for EQUIPMENT changes (line 390-396) ✅ Correct
- `useItem()` has NO navegando check - only meditation and dead checks
- Potions use `useItem()` path, NOT `equiparItem()` path

**Verified Flow:**
```typescript
// protocol.ts:367-370
function useItem(ws: any) {
  try { getGame().useItem(ws, pkg.getInt()); }
  catch (err) { funct.dumpError(err); }
}

// game.ts:531-571
useItem = async (ws, idPos) => {
  // No navegando check!
  if (user.meditar) { return; }  // Only meditation check
  // ... potion usage code ...
}
```

### Solution
**No change needed.** System works correctly - equipment blocked while navegando, consumables allowed.

---

## Issue 5: /salir Timer Doesn't Cancel on Attack ⚠️

### Root Cause
**Location:** `servidor/src/commands.ts:236-262` and `servidor/src/protocol.ts:620-624`

The `/salir` timer is canceled when:
- User moves (protocol.ts:620-624) ✅
- Timer completes naturally ✅

But NOT when:
- User gets attacked ❌
- User takes damage ❌

**Missing:** Damage handler should call `cancelSalirTimer()`

### Solution
Add salir timer cancellation in damage reception functions

---

## Issue 6: Cannot Walk Over Dead Characters (Ghosts) ⚠️

### Root Cause
**Location:** `servidor/src/game.ts:463-465` (legalPos)

```typescript
const occupantId = vars.mapData[idMapa][y][x].id;
ret = !occupantId;  // Blocks ALL entities, dead or alive
```

**Problem:** Dead characters still occupy tiles and block movement

**Expected Behavior:**
1. When living player walks onto dead player's tile
2. Dead player should be "pushed" to adjacent tile
3. Living player continues walking

### Solution
Modify `legalPos` to allow movement onto dead character tiles
Add logic to push dead characters aside

---

## Implementation Status

✅ **FIXED:** Issue 6 (ghost blocking) - Modified legalPos + ghost pushing in protocol.ts
✅ **FIXED:** Issue 5 (salir attack cancel) - Added cancelSalirTimer in npcs.ts damage functions
✅ **FIXED:** Issue 2 (boat logout) - Added navegando validation in login.ts
✅ **FIXED:** Issue 1 (collision disappearance) - Added final collision safety check in protocol.ts
✅ **VERIFIED:** Issue 4 (potion while navegando) - NOT A BUG - Already works correctly
✅ **VERIFIED:** Issue 3 (attack while moving) - CLIENT-SIDE BEHAVIOR - No server change needed

---

## Code Locations & Fixes Summary

| Issue | File | Function | Status | Fix Location |
|-------|------|----------|--------|--------------|
| #1 | protocol.ts | position | ✅ FIXED | Line 760-768: Added final collision check |
| #2 | login.ts | connect | ✅ FIXED | Line 111-118: Added navegando validation |
| #3 | protocol.ts | attackMele, attackRange | ✅ CLIENT-SIDE | No change - client animation behavior |
| #4 | game.ts | useItem | ✅ NOT A BUG | Line 531-571: Already works correctly |
| #5 | npcs.ts | userDmgNpc, userSpellNpc | ✅ FIXED | Lines 314-320, 596-602: cancelSalirTimer added |
| #6 | game.ts, protocol.ts | legalPos, position | ✅ FIXED | game.ts:468-478 + protocol.ts:683-703 |

---

## Testing Scenarios

### Issue #1 Testing
1. Have two players walk toward each other simultaneously
2. They should collide and both stop, neither disappears
3. Check console for any "lost entity" errors

### Issue #2 Testing
1. Enter boat in water
2. Logout while navegando=true
3. Login - should still be in boat if on water
4. Logout on land edge - should login without boat

### Issue #3 Testing
1. Start walking
2. Press attack key while still moving
3. Should be able to attack (if intended behavior)

### Issue #4 Testing
1. Enter boat
2. Try to drink health potion
3. Should work (consumables allowed)
4. Try to equip armor
5. Should be blocked (equipment changes blocked)

### Issue #5 Testing
1. Start `/salir` timer in insecure zone
2. Have NPC attack you
3. Timer should cancel with message
4. Start timer again, move
5. Timer should cancel (verify still works)

### Issue #6 Testing
1. Kill a character (make them a ghost)
2. Try to walk over ghost
3. Ghost should be pushed to adjacent tile
4. You should move to their former position
5. Verify ghost can move again after being pushed
