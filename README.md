# OPEN AO

OPEN AO es mod server de Argentum Online.
El código es un monorepo con cliente web, servidor de juego y paquete de protocolo compartido.

Este README esta preparado para uso open source: onboarding rapido, reglas de contribucion y practicas de seguridad.

## Estado

- Desarrollo activo
- Se aceptan issues y pull requests

## Estructura del repositorio

- `cliente/`: app web (Vite + React)
- `servidor/`: backend de juego (Node + TypeScript)
- `packages/protocol/`: tipos/protocolo compartido
- `scripts/`: utilidades de build y validacion

## Requisitos

- Node.js 20 o superior
- pnpm 9 o superior

## Primer setup

1. Instalar dependencias:

```bash
pnpm install
```

2. Crear entornos locales a partir de ejemplos:

```bash
cp servidor/.env.example servidor/.env
cp cliente/.env.example cliente/.env
```

3. Completar valores reales en `servidor/.env` (por ejemplo `SESSION_SECRET`, `MONGO_URL`).

## Desarrollo local

Levantar cliente y servidor en paralelo:

```bash
pnpm run dev
```

Comandos utiles por paquete:

```bash
pnpm --filter @ao/servidor dev
pnpm --filter @ao/cliente dev
```

## Testing y calidad

```bash
pnpm --filter @ao/servidor lint
pnpm --filter @ao/servidor test
pnpm --filter @ao/cliente test
```

## Build

```bash
pnpm run build:protocol
pnpm run build:servidor
pnpm run build:cliente
```

## Como contribuir

Antes de abrir PR:

1. Abri un issue (bug o feature) para discutir el cambio.
2. Crea una rama dedicada (`feat/*`, `fix/*`, `chore/*`).
3. Corre lint/tests.
4. Abri PR usando la plantilla.

Documentacion de contribucion:

- `CONTRIBUTING.md`
- `.github/PULL_REQUEST_TEMPLATE.md`
- `.github/ISSUE_TEMPLATE/`

## Reglas de merge

- No se permite merge directo a `main`.
- Todo entra por Pull Request.
- Se requiere aprobacion de reviewer.
- Los checks de CI deben pasar.

## Seguridad

- No subir secretos, tokens ni credenciales.
- No commitear archivos `.env`.
- Reportes de vulnerabilidad por canal privado (no issue publico).

Proceso completo en `SECURITY.md`.

## Automatizaciones incluidas

- CI de tests/lint en Pull Requests
- Escaneo de secretos en CI
- Dependabot semanal para dependencias
- CODEOWNERS para control de revisiones

## Licencia

MIT. Ver `LICENSE`.

## Contacto

- Email: patofunes@gmail.com
- GitHub: @elpatoenlasolas
- Twitter: @pfc_vdm
