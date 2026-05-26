---
applyTo: "servidor/src/**"
---

# Argentum Online — Crafting & Skills

## Resource Gathering

### Talar (Woodcutting)
- `EsfuerzoTalarGeneral = 4` — stamina cost for non-Leñador class
- `EsfuerzoTalarLenador = 2` — stamina cost for Leñador class

### Pescar (Fishing)
- `EsfuerzoPescarGeneral = 3` — stamina cost for non-Pescador class
- `EsfuerzoPescarPescador = 1` — stamina cost for Pescador class

### Excavar / Minar (Digging / Mining)
- `EsfuerzoExcavarGeneral = 5` — stamina cost for non-Minero class
- `EsfuerzoExcavarMinero = 2` — stamina cost for Minero class

## Stealth System

### Ocultarse (Hide) Skill
Success chance formula:
```
P(skill) = (2e-6 * skill - 2e-4) * skill² + 6.4e-3 * skill + 11.24
```
(result as a percentage)

### Class-Specific Hide Rules
- **Cazador (Hunter)**: can remain hidden above 90 skill when wearing specific armor (objIndex 648 or 360)
- **Pirata**: transforms into ghost ship graphic when hidden while on water
- **Druida**: can use Mimetizar spell to disguise as an NPC while hidden

## Boats
| Name | ObjIndex |
|------|----------|
| Barca | 84 |
| Galera | 85 |
| Galeón | 86 |

Faction variants exist for each boat type. While in a boat, player enters `navegando=true` state — they can only move on water tiles (`hayAgua = true`).

## Crafting System
- `PORCENTAJE_MATERIALES_UPGRADE = 0.85` — 85% material efficiency on upgrades/recipes
- Artesano NPCs provide crafting services (blacksmith weapons/armor)

## Skill List (relevant to server logic)
- `Tacticas` — affects evasion and shield block chance
- `MagiaAnimal` — beast mastery / pet control
- `MagiaElemental` / `MagiaClerical` / `MagiaOscula` — spell skill categories
- `Ocultarse` — stealth skill
- `Robo` — pickpocket skill
- `Comerciar` — merchant discount
- `Liderazgo` — party/leadership
- `Herreria` — blacksmithing
- `Carpinteria` — woodworking
- `Pesca` — fishing
- `Mineria` — mining
- `Talar` — woodcutting
- `Navegacion` — boating

## Upgrade Mechanic
- `PORCENTAJE_MATERIALES_UPGRADE = 0.85`: when crafting upgrades, 85% of materials are consumed (15% chance to save materials)
