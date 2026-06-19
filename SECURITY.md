# Politica de Seguridad

## Versiones soportadas

La rama principal (`main`) es la version soportada para reportes de seguridad.

## Como reportar una vulnerabilidad

No abras un issue publico para vulnerabilidades.

Envia un reporte privado con:
- descripcion del problema
- impacto esperado
- pasos para reproducir
- evidencia tecnica (logs, payloads, PoC)

Canales recomendados:
- GitHub Security Advisories del repositorio (preferido)
- contacto directo del mantenedor

## Tiempos esperados

- Acuse de recibo: dentro de 72 horas
- Evaluacion inicial: dentro de 7 dias
- Plan de remediacion: segun severidad

## Buenas practicas para contributors

- No commitear secretos, tokens ni credenciales
- Usar solo `.env.example` como referencia
- No subir artefactos de build con informacion sensible
