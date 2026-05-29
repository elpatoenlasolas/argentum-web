---
name: save-protocol
summary: Mapeo end-to-end de acciones jugables (movimiento, click, chat, ataques)
applyTo: "cliente/src/**, servidor/src/**"
---

# Save: Playability packet/handler mapping

Resumen: Documenta el flujo cliente → paquete → handler servidor → módulos llamados, para acciones jugables: movimiento, click/tile, chat y combate.

## Origen cliente (acciones)
- Movimiento / teclado & UI: `cliente/src/engine/engine.ts` — funciones: `moveScreen`, `moveTo`, handlers de teclado, `hit()`.
- Click / interacción con tiles: `cliente/src/engine/engine.ts` — `clickCanvas` (también envía `attackSpell` / `attackRange` si hay selección).
- Chat / diálogo: `cliente/src/engine/general.ts` — `sendDialog`.
- Serialización de paquetes (cliente): `cliente/src/engine/connection/package.ts` — clase `Package`.

## IDs de paquete (fuente única)
Ver: `packages/protocol/src/packets.ts`
- Cliente → Servidor (ejemplos):
  - `changeHeading` = `serverPacketID.changeHeading`
  - `click` = `serverPacketID.click`
  - `position` = `serverPacketID.position`
  - `dialog` = `serverPacketID.dialog`
  - `attackMele` = `serverPacketID.attackMele`
  - `attackRange` = `serverPacketID.attackRange`
  - `attackSpell` = `serverPacketID.attackSpell`

## Envío y recepción (capa de transporte)
- WebSocket cliente envía `ArrayBuffer` obtenido desde `Package.dataSend()`.
- Servidor recibe en `servidor/src/server.ts` → `packageBuffer` → `protocol.handleData(ws, packageID)`.

## Router de servidor y handlers
- Dispatcher: `servidor/src/protocol.ts` (mapea `packageID` → handler).
- Handlers relevantes:
  - Movimiento: `position` handler
  - Clicks: `eventClick` handler
  - Chat: `dialog` handler
  - Combate: `attackMele`, `attackRange`, `attackSpell`
  - Inventario/acciones: `useItem`, `equiparItem`, `tirarItem`, `agarrarItem`, `buyItem`, `sellItem`, etc.

## Lógica de juego y respuesta
- `game` (`servidor/src/game.ts`): implementa reglas de dominio (checks, `legalPos`, `telep`, `accionPescar`, `openDoor`, combate, etc.).
- `handleProtocol` (`servidor/src/handleProtocol.ts`): construye paquetes servidor→cliente.
- `socket` (`servidor/src/socket.ts`): envía paquetes a clientes individuales / broadcast / area (`send`, `sendAll`, `loopArea`).

## Ejemplo de flujo (movimiento)
1. Cliente `moveScreen` escribe `serverPacketID.position` + `byte` con la dirección y hace `ws.send()`.
2. Servidor `server.ts` recibe bytes → `packageBuffer.getPackageID()` → `protocol.handleData(ws, id)`.
3. `protocol` ejecuta `position` → valida, llama a `game.legalPos`, actualiza `mapData` y usa `handleProtocol.actPosition`/`actPositionServer` para notificar a clientes cercanos.

## Notas útiles
- IDs de paquete son canónicos en `packages/protocol/src/packets.ts`.
- `handleProtocol` contiene todos los constructores de paquetes de salida.
- Para cambios en comportamiento de interacción, modificar `game.ts` (lógica) y `protocol.ts` (validaciones/dispatch).

---
Guía rápida:
- Archivo creado: .github/agents/save-protocol.agent.md
- Dime si quieres que lo agregue al control de versiones y lo empuje.
