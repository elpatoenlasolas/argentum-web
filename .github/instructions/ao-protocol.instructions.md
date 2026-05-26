---
applyTo: "servidor/src/protocol.ts,cliente/src/engine/**"
---

# Argentum Online — Protocol

## General
- **Binary protocol**, byte-queue based — all packets are binary (no JSON over WebSocket)
- **Anti-flood**: max 10 packets per 40ms per client
- Packets are identified by a leading opcode byte

## Server → Client Packets
| Packet | Description |
|--------|-------------|
| `Logged` | Login confirmed |
| `RemoveDialogs` | Close all dialogs |
| `NavigateToggle` | Enter/exit boat mode |
| `Disconnect` | Kick/disconnect user |
| `CommerceEnd` / `CommerceInit` | Commerce session lifecycle |
| `BankEnd` / `BankInit` | Bank session lifecycle |
| `UpdateSta` / `UpdateMana` / `UpdateHP` / `UpdateGold` / `UpdateExp` | Stat bar updates |
| `ChangeMap` | Teleport to new map + position |
| `PosUpdate` | Snap player to authoritative position |
| `ChatOverHead` | Floating chat bubble above character |
| `ConsoleMsg` | Message to chat console |
| `GuildChat` | Guild channel message |
| `ShowMessageBox` | Dialog popup |
| `UserIndexInServer` | Assign client's user slot index |
| `CharacterCreate` | Spawn a new character on screen |
| `CharacterRemove` | Remove a character from screen |
| `CharacterMove` | Move character to new tile |
| `ForceCharMove` | Force character position update |
| `CharacterChange` | Change character appearance |
| `HeadingChange` | Change character facing direction |
| `ObjectCreate` | Place an object on the map |
| `ObjectDelete` | Remove an object from the map |
| `BlockPosition` | Mark a tile as blocked at runtime |
| `PlayMp3` / `PlayMidi` / `PlayWave` | Audio playback |
| `AreaChanged` | Ambient/area change notification |
| `PauseToggle` | Pause/unpause game |
| `RainToggle` | Toggle rain effect |
| `CreateFX` | Play a visual FX at position |
| `UpdateUserStats` | Full stats update packet |
| `ChangeInventorySlot` | Update an inventory slot |
| `ChangeBankSlot` | Update a bank slot |
| `ChangeSpellSlot` | Update a spell slot |
| `Atributes` | Send character attributes |
| `BlacksmithWeapons` / `BlacksmithArmors` | Blacksmith item lists |
| `errorMsg` | Error message to client |
| `Blind` | Apply/remove blind effect |
| `Dumb` | Apply/remove dumb (estupidez) effect |
| `ShowSignal` | Show map signal/sign |
| `UpdateHungerAndThirst` | Hunger and thirst levels |
| `Fame` | Fame/reputation update |
| `MiniStats` | Mini stats bar update |
| `LevelUp` | Level-up notification |
| `SetInvisible` | Set character invisible flag |
| `DiceRoll` | Dice roll result |
| `MeditateToggle` | Enter/exit meditation |
| `SendSkills` | Send full skill list |
| `CreateDamage` | Floating damage number |
| `proyectil` | Projectile animation |

## Client → Server Packets
| Packet | Description |
|--------|-------------|
| `LoginExistingChar` | Login with existing character |
| `ThrowDices` | Roll dice during character creation |
| `LoginNewChar` | Create and login new character |
| `Talk` | Normal chat |
| `Yell` | Shout (wider range) |
| `Whisper` | Private message |
| `Walk` | Movement step (direction) |
| `RequestPositionUpdate` | Request server to confirm position |
| `Attack` | Melee attack |
| `PickUp` | Pick up item from floor |
| `SafeToggle` | Toggle safe mode |
| `Drop` | Drop item from inventory |
| `CastSpell` | Cast a spell |
| `LeftClick` | Left click — Work action (use skill on tile) |
| `DoubleClick` | Double click — Accion (interact with NPC/object) |
| `Work` | Activate a work/skill |
| `UseItem` | Use item from inventory |
| `EquipItem` | Equip/unequip item |
| `ChangeHeading` | Change facing direction only (no movement) |
| `ModifySkills` | Distribute skill points |
| `Train` | Train with a trainer NPC |
| `CommerceBuy` / `CommerceSell` | Commerce transactions |
| `BankExtract` / `BankDeposit` | Bank transactions |
| `ForumPost` | Post to in-game forum |
| `MoveSpell` | Rearrange spell slots |
| `UserCommerceOffer` / `UserCommerceOk` / `UserCommerceReject` / `UserCommerceConfirm` / `UserCommerceEnd` | Player-to-player trade |

## Chat Font Types
| Constant | Usage |
|----------|-------|
| `FONTTYPE_INFO` | General info messages |
| `INFOBOLD` | Bold info messages |
| `EJECUCION` | Action/execution messages |
| `PARTY` | Party chat |
| `VENENO` | Poison/damage over time messages |
| `GUILD` | Guild chat |
| `SERVER` | Server announcements |
| `GUILDMSG` | Guild system messages |
| `CONSEJO` | Council messages |
| `FIGHT` | Combat messages |

## Movement Pipeline (server)
1. Receive `Walk` packet with direction
2. Compute `(posX, posY)` from direction + current position
3. Check `tileExit` on destination tile → if exists, `game.telep()` immediately
4. Check `game.legalPos(posX, posY, map, navegando)` → if false, log + `actPositionServer` snap-back
5. Check flood state (interval timer)
6. Update `user.pos`, broadcast `CharacterMove` to nearby users

## Teleport Behavior
- Server checks `tileExit` BEFORE `legalPos`
- If destination map is not loaded: teleport fails silently (returns early with no notification to client)
- Client predicts movement optimistically; server sends `PosUpdate`/`ChangeMap` to correct

## Anti-Flood
- Per-client counter reset every 40ms
- If > 10 packets within window: client flagged, subsequent packets ignored
