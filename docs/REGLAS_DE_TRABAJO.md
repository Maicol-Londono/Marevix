# Reglas de trabajo de MAREVIX

## Regla de ayuda y Guía de usuario

Cada vez que se cree o modifique algo que el usuario pueda ver o usar, **en el mismo cambio** se crea o actualiza su ayuda y la Guía de usuario. No se hace después ni en otro cambio.

### Qué cuenta como "algo"
Una pantalla nueva o rehecha, una tarjeta, un indicador, una tabla, un botón o acción, un estado nuevo, un rol o permiso, un flujo, o un dato que pasa de ejemplo a real (o al revés). También cuando una función "pendiente" deja de serlo: el texto debe dejar de decir que no existe.

### Dónde se hace (un solo lugar)
- `apps/web/src/help/catalog.ts`: el catálogo `HELP` con cada texto (qué es y cómo funciona) y `GUIDE_VIEWS` con el orden de la Guía.
- La Guía (`/guia`) se alimenta del mismo catálogo, así que el icono "?" y la Guía no pueden contradecirse. Las secciones narrativas (conceptos, estados, roles, "aún no disponible", preguntas frecuentes) están en `apps/web/src/app/(app)/guia/page.tsx` y se editan ahí.

### Cómo se aplica
- Vista nueva: `<PageHeader help="clave" …>`, entrada en `HELP`, entrada en `GUIDE_VIEWS` y ítem en `components/nav.tsx`.
- Tarjeta nueva: `<CardHead title="…" help="clave" />`; indicador: `<StatCard help="clave" …>`; tabla: `HelpTip` en su esquina.
- Función que cambia: reescribir su texto en el catálogo y revisar las secciones narrativas de la Guía.
- Los textos describen lo que ocurre **hoy**, en español sencillo, sin términos técnicos.

### Cómo se comprueba
`npm run test:prisma` (archivo `packages/db/tests/help_coverage.test.ts`) falla si:
- una vista no tiene ayuda de página, o usa un `<h2>` suelto en lugar de `CardHead`;
- un indicador no tiene "?";
- una clave usada no existe en el catálogo, o una del catálogo no se usa en ninguna parte;
- una vista del menú o una entrada del catálogo no aparece en la Guía.

La prueba comprueba que la ayuda **exista y esté conectada**; que el texto sea **correcto y esté al día** lo revisa la persona que hace el cambio (y quien lo revisa).

### Lista de verificación de cada cambio
1. ¿Cambió algo visible? Entonces actualizo catálogo y Guía.
2. ¿Dejó de ser cierto algún texto existente (por ejemplo "aún no disponible")? Lo corrijo.
3. `npm run test:prisma` y `npm run typecheck` pasan.
4. Miré la pantalla en el navegador y las burbujas "?" se ven completas.
