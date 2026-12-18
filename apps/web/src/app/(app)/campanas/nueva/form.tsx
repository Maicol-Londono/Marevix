'use client';
import { useActionState } from 'react';
import { createCampaignAction, type CampaignFormState } from '../actions';

const initial: CampaignFormState = { errors: [], values: {} };
const CH = [['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['facebook', 'Facebook']] as const;

export function CampaignForm() {
  const [state, action, pending] = useActionState(createCampaignAction, initial);
  const v = (k: string, d = '') => (typeof state.values[k] === 'string' ? (state.values[k] as string) : d);
  const chosen = Array.isArray(state.values.canales) ? state.values.canales : ['instagram'];
  return (
    <form action={action} className="form form-wide" noValidate>
      {state.errors.length ? <div className="form-error" role="alert"><ul>{state.errors.map((e) => <li key={e}>{e}</li>)}</ul></div> : null}
      <fieldset className="card"><legend>Campaña</legend>
        <label><span>Nombre</span><small className="hint">Nombre interno para ubicar la campaña en la lista (3 a 120 caracteres).</small><input name="name" required maxLength={120} defaultValue={v('name')} placeholder="Ej.: Cuidado del agua – enero" /></label>
        <label><span>Objetivo de comunicación</span><small className="hint">Qué quiere lograr con el público: informar, atraer clientes, generar solicitudes… (5 a 500 caracteres).</small><textarea name="objective" required maxLength={500} rows={2} defaultValue={v('objective')} placeholder="Ej.: Que los gerentes de planta conozcan el servicio de tratamiento de aguas y pidan una visita técnica." /></label>
        <div className="grid-2">
          <label><span>Inicio (opcional)</span><small className="hint">Fecha en que arranca la campaña.</small><input name="startsOn" type="date" defaultValue={v('startsOn')} /></label>
          <label><span>Fin (opcional)</span><small className="hint">Debe ser igual o posterior al inicio.</small><input name="endsOn" type="date" defaultValue={v('endsOn')} /></label>
        </div>
      </fieldset>
      <fieldset className="card"><legend>Brief de generación</legend>
        <label><span>Servicio o tema</span><small className="hint">Sobre qué van las publicaciones (3 a 200 caracteres).</small><input name="servicio" required maxLength={200} defaultValue={v('servicio')} placeholder="Ej.: Tratamiento y cuidado del agua para uso industrial" /></label>
        <label><span>Público objetivo</span><small className="hint">A quién le hablan las publicaciones (3 a 200 caracteres).</small><input name="publicoObjetivo" required maxLength={200} defaultValue={v('publicoObjetivo')} placeholder="Ej.: Gerentes de planta e ingenieros de mantenimiento" /></label>
        <p className="hint">Canales: redes donde se usarán los textos. Elija al menos uno.</p>
        <div className="checks" role="group" aria-label="Canales">
          {CH.map(([code, label]) => <label key={code} className="check"><input type="checkbox" name="canales" value={code} defaultChecked={chosen.includes(code)} /> {label}</label>)}
        </div>
        <div className="grid-2">
          <label><span>Idioma</span><small className="hint">Idioma en que se escribirán los textos.</small><select name="idioma" defaultValue={v('idioma', 'es')}><option value="es">Español</option><option value="en">English</option></select></label>
          <label><span>Cantidad de publicaciones (1 a 12)</span><small className="hint">Cada una incluirá texto e imagen. Para una primera prueba use 3.</small><input name="cantidadPublicaciones" type="number" min={1} max={12} required defaultValue={v('cantidadPublicaciones', '3')} /></label>
        </div>
        <label><span>Indicaciones adicionales (opcional)</span><small className="hint">Tono, cosas que evitar o ideas que quiere incluir (hasta 1000 caracteres).</small><textarea name="indicaciones" maxLength={1000} rows={3} defaultValue={v('indicaciones')} placeholder="Ej.: Tono profesional y cercano. No mencionar precios. Incluir un llamado a agendar una visita." /></label>
      </fieldset>
      <div className="actions"><button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Guardando…' : 'Crear campaña'}</button></div>
    </form>
  );
}
