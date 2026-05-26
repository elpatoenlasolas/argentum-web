---
applyTo: "servidor/src/**"
---

# Argentum Online — Combat System

## Hit Probability Formula
```
ProbExito = max(10, min(90, 50 + (PoderAtaque - Evasion) * 0.4))
```

## Attack Power (PoderAtaque) — same formula for Armas, Proyectiles, Wrestling
```
skill < 31  → skill * ModClase.Ataque
31–60       → (skill + AGI) * ModClase.Ataque
61–90       → (skill + 2*AGI) * ModClase.Ataque
91+         → (skill + 3*AGI) * ModClase.Ataque

+2.5 * max(level - 12, 0)   (post-newbie bonus)
```

## Evasion Formula
```
Evasion = (Tacticas + Tacticas/33 * Agility) * ModClase.Evasion
        + 2.5 * max(Level - 12, 0)
```

## Shield
- Additional evasion: `Defensa * ModClase.Escudo / 2`
- Separate block chance: `max(10, min(90, 100 * Defensa / (Defensa + Tacticas)))`

## Special Attack: Acuchillar (Backstab)
- 20% chance to trigger on melee attack
- Damage multiplier: `× 0.2` (bonus damage, not full replace)

## Balance.dat Files
### Per-class modifiers (`ModClase`)
Fields: `Evasion`, `AtaqueArmas`, `DanoArmas`, `AtaqueProyectiles`, `DanoProyectiles`, `AtaqueWrestling`, `DanoWrestling`, `Escudo`

### Per-race modifiers (`ModRaza`)
Fields: `Fuerza`, `Agilidad`, `Inteligencia`, `Carisma`, `Constitucion` (multipliers applied to base stats)

## Kill Rewards
- Kill a user: `EXP += victim_level * 2`
- Kill an NPC: `NPC.flags.ExpCount` distributed to party
- Kill non-criminal user: `AsesinoRep += vlASESINO * 2`
- Kill criminal user: `NobleRep += vlNoble`
- Kill guardia NPC (index 6): `+500 AsesinoRep`

## NPC Combat Properties
- `AttackedBy` string: tracks which user attacked the NPC (for guard AI retaliation)
- ExpCount flag: XP reward value when NPC is killed

## Ring Protections (from equipped rings)
- `ImpideParalizar` — immune to Paralyze spell
- `ImpideAturdir` — immune to Stun/Dumb
- `ImpideCegar` — immune to Blind
