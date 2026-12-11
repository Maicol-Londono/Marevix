import Link from 'next/link';
import { PageHeader } from '@/components/ui';
import { GUIDE_VIEWS, HELP } from '@/help/catalog';
import { REVIEW_LABEL } from '@/demo/data';
import { requireViewer } from '@/server/session';

const SECTIONS = [
  { id: 'que-es', label: '¿Qué es MAREVIX?' },
  { id: 'conceptos', label: 'Conceptos clave' },
  { id: 'estados', label: 'Estados de revisión' },
  { id: 'vistas', label: 'Cada pantalla' },
  { id: 'real-demo', label: 'Qué es real y qué es ejemplo' },
  { id: 'roles', label: 'Roles' },
  { id: 'pendiente', label: 'Aún no disponible' },
  { id: 'faq', label: 'Preguntas frecuentes' },
];

export default async function GuidePage() {
  await requireViewer();
  return (
    <>
      <PageHeader title="Guía de usuario" help="guia" subtitle="Qué hace cada parte de MAREVIX y cómo usarla." />
      <div className="guide">
        <nav className="guide-toc" aria-label="Contenido de la guía">
          {SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`}>{s.label}</a>)}
        </nav>
        <div className="guide-body">
          <section className="card" id="que-es">
            <h2>¿Qué es MAREVIX?</h2>
            <p>MAREVIX es una plataforma para planificar, revisar y aprobar contenido de redes sociales. Cada empresa trabaja en su propio espacio: solo ve sus campañas, su contenido y sus usuarios, nunca los de otra empresa.</p>
            <p>El flujo previsto es: se planifica una <b>campaña</b> por semanas, cada día tiene una <b>pieza</b> (la idea), la pieza se escribe como <b>adaptación</b> para cada canal, una persona la <b>revisa</b> y, si está bien, la <b>aprueba</b>.</p>
            <p>Hoy la aplicación es una primera versión: muestra el recorrido completo con datos de ejemplo, pero las campañas ya son reales: se crean y se leen de la base de datos de su empresa.</p>
          </section>

          <section className="card" id="conceptos">
            <h2>Conceptos clave</h2>
            <dl className="glossary">
              <dt><b>Empresa activa</b></dt><dd>La empresa cuyos datos ve ahora, indicada arriba a la izquierda. Se determina en el servidor según su cuenta.</dd>
              <dt><b>Campaña</b></dt><dd>Plan de contenido de un periodo, organizado en semanas de lunes a domingo.</dd>
              <dt><b>Pieza conceptual</b></dt><dd>La idea de contenido de un día. Una por día y semana. No se aprueba directamente.</dd>
              <dt><b>Adaptación</b></dt><dd>La pieza escrita para un canal concreto (Instagram, Facebook, LinkedIn…). Es lo que se revisa y se aprueba.</dd>
              <dt><b>Versión</b></dt><dd>Cada redacción de una adaptación. Una versión nunca se edita: una corrección crea una nueva, y así queda el historial completo.</dd>
              <dt><b>Aprobación</b></dt><dd>Decisión humana sobre una versión exacta. El autor de una versión no puede aprobarla.</dd>
              <dt><b>Aprobado ≠ publicado</b></dt><dd>Aprobar significa que el contenido está listo; publicarlo en la red es otro paso, que todavía no existe.</dd>
            </dl>
          </section>

          <section className="card" id="estados">
            <h2>Estados de revisión</h2>
            <dl className="glossary">
              <dt><span className="badge tone-amber">{REVIEW_LABEL.PENDING_REVIEW}</span></dt><dd>Espera que una persona la revise.</dd>
              <dt><span className="badge tone-green">{REVIEW_LABEL.APPROVED}</span></dt><dd>Una versión fue aprobada.</dd>
              <dt><span className="badge tone-red">{REVIEW_LABEL.CHANGES_REQUESTED}</span></dt><dd>El revisor pidió cambios.</dd>
              <dt><span className="badge tone-orange">{REVIEW_LABEL.IN_CORRECTION}</span></dt><dd>Se está preparando la versión corregida.</dd>
              <dt><span className="badge tone-blue">{REVIEW_LABEL.POST_CORRECTION_REVIEW}</span></dt><dd>Existe la versión corregida y espera una nueva revisión.</dd>
            </dl>
          </section>

          <section id="vistas">
            <div className="card">
              <h2>Cada pantalla</h2>
              <p className="muted">Lo mismo que muestra el icono <span className="help"><span className="help-btn" aria-hidden="true">?</span></span> en cada pantalla y tarjeta.</p>
            </div>
            {GUIDE_VIEWS.map((v) => (
              <div className="card" key={v.href}>
                <h2><Link href={v.href}>{v.label}</Link></h2>
                <p>{HELP[v.page].what}</p>
                <p className="muted small">{'how' in HELP[v.page] ? HELP[v.page].how : ''}</p>
                {v.cards.map((c) => (
                  <div className="guide-card-help" key={c}>
                    <p><b>{HELP[c].title}.</b> {HELP[c].what}</p>
                    {'how' in HELP[c] ? <p className="muted small">{(HELP[c] as { how: string }).how}</p> : null}
                  </div>
                ))}
              </div>
            ))}
          </section>

          <section className="card" id="real-demo">
            <h2>Qué es real y qué es ejemplo</h2>
            <ul>
              <li>Las pantallas con el aviso amarillo <b>"Datos de demostración"</b> muestran información de ejemplo guardada en el código. No sale de la base de datos y nada de lo que haga se guarda.</li>
              <li>Las <b>campañas</b> (lista, creación y detalle) son reales y se guardan en la base de datos. Contenido, Aprobaciones y los indicadores del Dashboard siguen siendo de ejemplo hasta que se construya la generación.</li>
              <li>Los recuadros con la etiqueta <span className="pill-real">PostgreSQL</span> son lecturas reales de la base de datos, limitadas a su empresa.</li>
              <li>La inteligencia artificial todavía no genera contenido y no hay publicación en redes sociales.</li>
            </ul>
          </section>

          <section className="card" id="roles">
            <h2>Roles</h2>
            <p>Cada persona tiene un rol dentro de su empresa (se ve en Configuración):</p>
            <dl className="glossary">
              <dt><b>client_admin</b></dt><dd>Administra la empresa.</dd>
              <dt><b>editor</b></dt><dd>Prepara y corrige contenido.</dd>
              <dt><b>approver</b></dt><dd>Revisa y aprueba o pide cambios.</dd>
              <dt><b>viewer</b></dt><dd>Solo consulta.</dd>
            </dl>
            <p className="muted small">Hoy las acciones de edición y aprobación aún no existen en pantalla, así que el rol todavía no cambia lo que puede hacer.</p>
          </section>

          <section className="card" id="pendiente">
            <h2>Aún no disponible</h2>
            <p>Los botones deshabilitados con la etiqueta <span className="pending-tag" style={{ background: 'var(--gray-bg)' }}>pendiente</span> indican funciones previstas que todavía no están construidas:</p>
            <ul>
              <li>Crear campañas y agregar semanas.</li>
              <li>Generar contenido con IA.</li>
              <li>Aprobar o solicitar correcciones (la decisión no se registra).</li>
              <li>Invitar usuarios, asignar roles, cambiar de empresa y recuperar la contraseña.</li>
              <li>Conectar canales y publicar en redes sociales.</li>
            </ul>
          </section>

          <section className="card" id="faq">
            <h2>Preguntas frecuentes</h2>
            <h3>¿Por qué no puedo crear una cuenta?</h3>
            <p>El registro público está desactivado: las cuentas las crea el administrador de la plataforma.</p>
            <h3>¿Por qué no veo datos de otra empresa?</h3>
            <p>Es intencional: la base de datos aísla a cada empresa, y la empresa activa se decide en el servidor.</p>
            <h3>¿Por qué los números del Dashboard no coinciden con "Base de datos real"?</h3>
            <p>Los indicadores son de ejemplo; el recuadro real cuenta lo que existe en la base (por ejemplo, las campañas que usted ha creado).</p>
            <h3>Hice clic en "Aprobar" y no pasó nada.</h3>
            <p>Es esperado: el botón está deshabilitado porque la función todavía no está implementada.</p>
            <h3>No veo el texto de ayuda del "?"</h3>
            <p>Pase el mouse sobre el icono, haga clic o tóquelo, o llegue con la tecla Tab. Se cierra con Esc o al hacer clic fuera.</p>
            <h3>¿Puedo ver la contraseña mientras la escribo?</h3>
            <p>Sí. En la pantalla de inicio de sesión, el campo Contraseña tiene un botón con un ojo al final: púlselo para mostrar lo que escribió y vuelva a pulsarlo para ocultarlo. Úselo solo si nadie más puede ver su pantalla.</p>
            <h3>¿Puedo hacer clic en los números del Dashboard?</h3>
            <p>Sí. Cada tarjeta de indicadores abre la lista que está detrás del número: las campañas activas en Campañas, y las adaptaciones por revisar, aprobadas o con correcciones en Contenido, ya filtradas. También puede hacer clic en cada estado de la leyenda de "Estado de las adaptaciones". Para volver a ver todo, use el filtro "Todas".</p>
            <h3>¿Cómo abro el menú en el celular o la tableta?</h3>
            <p>En pantallas pequeñas el menú se oculta para dejar espacio al contenido. Toque el botón de las tres rayas, arriba a la izquierda, para abrirlo. Se cierra solo al elegir una opción, o con la X, tocando fuera del menú o con la tecla Escape.</p>
            <h3>¿Hay modo oscuro?</h3>
            <p>Sí. MAREVIX usa los colores claros u oscuros según la preferencia de su dispositivo o navegador y cambia sola cuando usted la cambia. Todavía no hay un botón para elegirlo dentro de la aplicación.</p>
          </section>
        </div>
      </div>
    </>
  );
}
