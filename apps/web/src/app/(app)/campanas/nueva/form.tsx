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
        <label><span>Nombre</span><input name="name" required maxLength={120} defaultValue={v('name')} /></label>
        <label><span>Objetivo de comunicación</span><textarea name="objective" required maxLength={500} rows={2} defaultValue={v('objective')} /></label>
        <div className="grid-2">
          <label><span>Inicio (opcional)</span><input name="startsOn" type="date" defaultValue={v('startsOn')} /></label>
          <label><span>Fin (opcional)</span><input name="endsOn" type="date" defaultValue={v('endsOn')} /></label>
        </div>
      </fieldset>
      <fieldset className="card"><legend>Brief de generación</legend>
        <label><span>Servicio o tema</span><input name="servicio" required maxLength={200} defaultValue={v('servicio')} /></label>
        <label><span>Público objetivo</span><input name="publicoObjetivo" required maxLength={200} defaultValue={v('publicoObjetivo')} /></label>
        <div className="checks" role="group" aria-label="Canales">
          {CH.map(([code, label]) => <label key={code} className="check"><input type="checkbox" name="canales" value={code} defaultChecked={chosen.includes(code)} /> {label}</label>)}
        </div>
        <div className="grid-2">
          <label><span>Idioma</span><select name="idioma" defaultValue={v('idioma', 'es')}><option value="es">Español</option><option value="en">English</option></select></label>
          <label><span>Cantidad de publicaciones (1 a 12)</span><input name="cantidadPublicaciones" type="number" min={1} max={12} required defaultValue={v('cantidadPublicaciones', '3')} /></label>
        </div>
        <label><span>Indicaciones adicionales (opcional)</span><textarea name="indicaciones" maxLength={1000} rows={3} defaultValue={v('indicaciones')} /></label>
      </fieldset>
      <div className="actions"><button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Guardando…' : 'Crear campaña'}</button></div>
    </form>
  );
}
