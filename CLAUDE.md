# MAREVIX: reglas de trabajo para quien modifique este repositorio

Lee `docs/REGLAS_DE_TRABAJO.md`. La regla que no se negocia:

**Todo cambio visible para el usuario (pantalla, tarjeta, botón, estado, flujo, rol) debe actualizar en el mismo cambio:**
1. los iconos "?" de esa pantalla o tarjeta, y
2. la Guía de usuario,

ambos en `apps/web/src/help/catalog.ts` (catálogo único) y, si es una vista nueva, en `GUIDE_VIEWS` y en el menú.
`npm run test:prisma` incluye `help_coverage.test.ts`, que falla si falta alguno. Un cambio no se da por terminado hasta que esa prueba pasa.
