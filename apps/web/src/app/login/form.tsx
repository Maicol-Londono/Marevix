'use client';
import { useActionState, useState } from 'react';
import { signInAction, type LoginState } from './actions';

const initial: LoginState = { error: null };

export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, initial);
  const [showPassword, setShowPassword] = useState(false);
  return (
    <form action={action} className="form" noValidate>
      <label>
        <span>Correo</span>
        <input name="email" type="email" autoComplete="username" required autoFocus maxLength={254} />
      </label>
      <label>
        <span id="password-label">Contraseña</span>
        <span className="pw-wrap">
          <input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={128} aria-labelledby="password-label" />
          <button type="button" className="pw-toggle" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword} aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
            {showPassword ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 20C5 20 1 12 1 12a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A10.9 10.9 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24M1 1l22 22" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
            )}
          </button>
        </span>
      </label>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      <button type="submit" className="btn btn-primary btn-block" disabled={pending}>{pending ? 'Ingresando…' : 'Ingresar'}</button>
    </form>
  );
}
