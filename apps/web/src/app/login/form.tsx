'use client';
import { useActionState } from 'react';
import { signInAction, type LoginState } from './actions';

const initial: LoginState = { error: null };

export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, initial);
  return (
    <form action={action} className="form" noValidate>
      <label>
        <span>Correo</span>
        <input name="email" type="email" autoComplete="username" required autoFocus maxLength={254} />
      </label>
      <label>
        <span>Contraseña</span>
        <input name="password" type="password" autoComplete="current-password" required maxLength={128} />
      </label>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      <button type="submit" className="btn btn-primary btn-block" disabled={pending}>{pending ? 'Ingresando…' : 'Ingresar'}</button>
    </form>
  );
}
