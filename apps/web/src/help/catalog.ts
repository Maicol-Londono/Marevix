/**
 * Catalogo unico de textos de ayuda. Lo usan los iconos "?" de cada vista/tarjeta y la Guia de usuario,
 * para que ambos digan siempre lo mismo. Describe el comportamiento ACTUAL de la aplicacion:
 * lo que es de demostracion se dice como tal y lo que aun no existe se marca como pendiente.
 */
export type HelpEntry = { title: string; what: string; how?: string };

export const HELP = {
  // ---- Barra lateral
  'empresa-activa': {
    title: 'Empresa activa',
    what: 'Es la empresa cuyos datos está viendo ahora. Todo lo que aparece en pantalla pertenece solo a esa empresa.',
    how: 'La define el servidor según su cuenta; no se puede cambiar desde el navegador. Cambiar de empresa todavía no está disponible.',
  },

  // ---- Dashboard
  dashboard: {
    title: 'Dashboard',
    what: 'Resumen de la empresa activa: cuántas campañas hay, qué espera revisión, qué ya se aprobó y qué se está corrigiendo.',
    how: 'Los indicadores, la semana y la cola son de ejemplo. Solo el recuadro "Base de datos real" lee información real.',
  },
  'dashboard.campanas-activas': {
    title: 'Campañas activas',
    what: 'Cantidad de campañas en estado "Activa".',
    how: 'Se calcula sobre datos de ejemplo. Una campaña es el plan de contenido de un periodo, organizado en semanas. Haga clic en la tarjeta para abrir Campañas filtrada por las activas.',
  },
  'dashboard.por-revisar': {
    title: 'Adaptaciones por revisar',
    what: 'Adaptaciones que esperan una decisión: "Pendiente de revisión" más "Revisión posterior a corrección".',
    how: 'Es la carga de trabajo de quien revisa. Haga clic en la tarjeta para ver en Contenido solo esas adaptaciones; la cola con los botones de decisión está en Aprobaciones.',
  },
  'dashboard.aprobadas': {
    title: 'Aprobadas',
    what: 'Adaptaciones cuya versión fue aprobada por una persona.',
    how: 'Aprobado no significa publicado: la publicación en redes sociales todavía no existe. Haga clic en la tarjeta para ver en Contenido solo las aprobadas.',
  },
  'dashboard.correcciones': {
    title: 'Con correcciones',
    what: 'Adaptaciones con una corrección solicitada o que ya se están corrigiendo.',
    how: 'Cuando la corrección termina, la nueva versión vuelve a "Revisión posterior a corrección". Haga clic en la tarjeta para ver en Contenido solo esas adaptaciones.',
  },
  'dashboard.estado': {
    title: 'Estado de las adaptaciones',
    what: 'Cómo se reparten todas las adaptaciones entre los estados de revisión.',
    how: 'Cada color de la barra es un estado y su ancho es proporcional a la cantidad; la leyenda muestra el número exacto. Haga clic en un estado de la leyenda para ver en Contenido solo esas adaptaciones.',
  },
  'dashboard.semana': {
    title: 'Semana en curso',
    what: 'Las piezas planificadas para cada día, de lunes a domingo.',
    how: 'Un día con pieza se marca en color y muestra su título; al hacer clic abre Contenido. Un guion indica que ese día no tiene pieza.',
  },
  'dashboard.cola': {
    title: 'Cola de revisión',
    what: 'Las primeras adaptaciones que esperan decisión, con su canal y estado.',
    how: 'Haga clic en una para ver su detalle. "Ver aprobaciones" abre la lista completa.',
  },
  'dashboard.real': {
    title: 'Base de datos real',
    what: 'Único recuadro con información real: se lee de PostgreSQL y solo trae datos de su empresa (aislamiento por empresa).',
    how: 'Muestra la empresa activa, su rol y cuántas campañas y lotes semanales hay registrados. Está en cero porque aún no existen funciones para crearlos.',
  },

  // ---- Campañas
  campanas: {
    title: 'Campañas',
    what: 'Lista de las campañas de la empresa. Cada campaña se organiza en semanas de lunes a domingo.',
    how: 'Son campañas reales guardadas en la base de datos. Haga clic en el nombre para ver su brief. "Nueva campaña" aparece solo si su rol es administrador o editor.',
  },
  'campanas.tabla': {
    title: 'Tabla de campañas',
    what: 'Una fila por campaña real de la empresa, con su objetivo, estado, periodo y cuántas publicaciones se pidieron en el brief.',
    how: 'Los botones de arriba filtran por estado: Borrador, Activa o Cerrada. Una campaña nueva nace en Borrador.',
  },
  'campanas.nueva': {
    title: 'Nueva campaña',
    what: 'Formulario para crear una campaña real y registrar el brief con el que luego se pedirá la generación de contenido.',
    how: 'Cada campo trae una descripción debajo del título y un ejemplo en gris. Complete nombre, objetivo, servicio, público, canales, idioma y cantidad (1 a 12). Al guardar, la campaña queda en Borrador. Crear una campaña no genera nada con IA.',
  },
  'campanas.brief': {
    title: 'Brief de generación',
    what: 'Los datos que se enviarán al generador de contenido: servicio, público, canales, idioma y cantidad de publicaciones.',
    how: 'Es de solo lectura. Aún no hay botón para solicitar la generación: llega en el siguiente bloque.',
  },
  'campanas.detalle': {
    title: 'Detalle de campaña',
    what: 'Los datos de una campaña real y su brief de generación.',
    how: 'Muestra los datos reales de la campaña y su brief. Las piezas generadas aparecerán aquí cuando exista la generación.',
  },

  // ---- Contenido
  contenido: {
    title: 'Contenido',
    what: 'Aquí se ve el contenido en dos niveles: la pieza conceptual (la idea del día) y sus adaptaciones (el texto concreto para cada red social).',
    how: 'Lo que se revisa y aprueba es la adaptación, no la pieza. "Generar contenido con IA" aún no existe: nada se genera automáticamente.',
  },
  'contenido.piezas': {
    title: 'Piezas conceptuales',
    what: 'La idea de contenido de cada día, dentro de una campaña y semana.',
    how: 'Una pieza por día y semana. No se aprueban directamente: se aprueban sus adaptaciones. La última columna cuenta cuántas adaptaciones tiene.',
  },
  'contenido.adaptaciones': {
    title: 'Adaptaciones por canal',
    what: 'La versión de cada pieza escrita para un canal (por ejemplo Instagram o LinkedIn).',
    how: 'Use los filtros para ver solo un estado, o los grupos "Por revisar" y "Con correcciones" (los mismos números del Dashboard); debajo se indica cuántas se muestran. Al llegar desde el Dashboard el filtro ya viene aplicado. "Versión actual" es la última redacción; "Aprobación" indica qué versión fue aprobada, si existe. Haga clic en el título para abrir el detalle.',
  },

  // ---- Detalle de adaptación
  'contenido.detalle': {
    title: 'Detalle de adaptación',
    what: 'Una adaptación completa: la idea original, el texto actual, la decisión de revisión y todo su historial de versiones.',
    how: 'Los botones de decisión todavía no funcionan (están rotulados "pendiente").',
  },
  'contenido.detalle.pieza': {
    title: 'Pieza y versión actual',
    what: 'Arriba, la idea original de la pieza. Abajo, el texto vigente de esta adaptación.',
    how: 'El recuadro de imagen es un espacio reservado: las imágenes todavía no existen.',
  },
  'contenido.detalle.revision': {
    title: 'Revisión y aprobación',
    what: 'Zona donde se decidirá sobre la versión actual: aprobarla o solicitar una corrección.',
    how: 'Aprobar y publicar son cosas distintas. El autor de una versión no puede aprobarla. Hoy los botones no registran nada.',
  },
  'contenido.detalle.versiones': {
    title: 'Versiones',
    what: 'Historial de redacciones de esta adaptación, de la más reciente a la más antigua, con autor y fecha.',
    how: 'Una versión nunca se modifica: una corrección crea una versión nueva. "Actual" marca la vigente y "Aprobada" la que se aprobó.',
  },

  // ---- Aprobaciones
  aprobaciones: {
    title: 'Aprobaciones',
    what: 'Centro de decisiones: la aprobación la toma una persona sobre una versión exacta de una adaptación.',
    how: 'Hoy es de ejemplo: ninguna decisión se guarda.',
  },
  'aprobaciones.pendientes': {
    title: 'Pendientes de decisión',
    what: 'Adaptaciones esperando que alguien las apruebe o pida cambios.',
    how: 'El número junto al título es la cantidad. Haga clic en el título para leer el texto antes de decidir.',
  },
  'aprobaciones.historial': {
    title: 'Historial de aprobaciones',
    what: 'Adaptaciones ya aprobadas, con la versión aprobada y quién la aprobó.',
    how: 'Es de ejemplo. Aprobada no significa publicada.',
  },

  // ---- Configuracion
  configuracion: {
    title: 'Configuración',
    what: 'Datos de la empresa activa y de su cuenta. Por ahora es solo de lectura.',
    how: 'Invitar usuarios, asignar roles y conectar canales aún no están disponibles.',
  },
  'configuracion.empresa': {
    title: 'Empresa activa',
    what: 'Datos de identificación de la empresa, leídos de la base de datos real.',
    how: 'Identificador: nombre corto único. Zona horaria: la usan las semanas y fechas. Estado: si la empresa está activa.',
  },
  'configuracion.cuenta': {
    title: 'Su cuenta',
    what: 'Su nombre, correo y el rol que tiene en la empresa activa.',
    how: 'El rol define qué le corresponde hacer. client_admin administra, editor crea, approver aprueba y viewer solo consulta; hoy la pantalla aún no restringe acciones por rol.',
  },
  'configuracion.pendiente': {
    title: 'Pendiente de autorización',
    what: 'Funciones previstas que todavía no se pueden usar desde esta pantalla.',
    how: 'Los botones deshabilitados con la etiqueta "pendiente" indican qué falta.',
  },

  // ---- Guia
  guia: {
    title: 'Guía de usuario',
    what: 'Explica para qué sirve cada sección de MAREVIX, los términos que se usan y qué funciona hoy.',
    how: 'Los iconos "?" de cada pantalla muestran la misma información en el lugar donde la necesita.',
  },
} as const satisfies Record<string, HelpEntry>;

export type HelpId = keyof typeof HELP;

/** Vistas en el orden en que aparecen en la Guia: ruta, nombre, ayuda de la vista y de sus tarjetas. */
export const GUIDE_VIEWS: { href: string; label: string; page: HelpId; cards: HelpId[] }[] = [
  { href: '/', label: 'Dashboard', page: 'dashboard', cards: ['dashboard.campanas-activas', 'dashboard.por-revisar', 'dashboard.aprobadas', 'dashboard.correcciones', 'dashboard.estado', 'dashboard.semana', 'dashboard.cola', 'dashboard.real'] },
  { href: '/campanas', label: 'Campañas', page: 'campanas', cards: ['campanas.tabla', 'campanas.nueva', 'campanas.detalle', 'campanas.brief'] },
  { href: '/contenido', label: 'Contenido', page: 'contenido', cards: ['contenido.piezas', 'contenido.adaptaciones', 'contenido.detalle', 'contenido.detalle.pieza', 'contenido.detalle.revision', 'contenido.detalle.versiones'] },
  { href: '/aprobaciones', label: 'Aprobaciones', page: 'aprobaciones', cards: ['aprobaciones.pendientes', 'aprobaciones.historial'] },
  { href: '/configuracion', label: 'Configuración', page: 'configuracion', cards: ['configuracion.empresa', 'configuracion.cuenta', 'configuracion.pendiente'] },
];
