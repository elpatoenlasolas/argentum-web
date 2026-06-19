# Guia de Contribucion

Gracias por contribuir a NewAO.

## Flujo de trabajo

1. Hace fork del repo.
2. Crea una rama descriptiva (`feat/...`, `fix/...`, `chore/...`).
3. Implementa cambios pequenos y enfocados.
4. Agrega o actualiza tests cuando corresponda.
5. Abre un Pull Request usando la plantilla.

## Requisitos antes de abrir PR

Ejecuta localmente:

```bash
pnpm install
pnpm --filter @ao/servidor lint
pnpm --filter @ao/servidor test
pnpm --filter @ao/cliente test
```

## Reglas de merge

- Todo cambio debe entrar por Pull Request.
- Se requiere al menos 1 aprobacion de reviewer.
- Los checks de CI deben pasar.
- No se permite merge directo a `main`.

## Configuracion recomendada del repo (GitHub)

En `Settings > Branches > Add branch protection rule` para `main`:

- Require a pull request before merging
- Require approvals: 1 o mas
- Require review from Code Owners
- Require status checks to pass before merging
- Require branches to be up to date before merging
- Include administrators

## Issues y tickets

Usa los templates de issues para:
- bugs
- feature requests

Inclui pasos de reproduccion y contexto tecnico para acelerar revision.

## Seguridad

No reportes vulnerabilidades en issues publicos. Usa `SECURITY.md`.
