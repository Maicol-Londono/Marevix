'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuth } from '@/server/auth';

export interface LoginState { error: string | null }

/** Inicio de sesion. Mensaje unico ante cualquier fallo: no revela si el correo existe ni si la cuenta esta inactiva. */
export async function signInAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = form.get('email');
  const password = form.get('password');
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password || email.length > 254 || password.length > 128) {
    return { error: 'Ingrese su correo y contraseña.' };
  }
  try {
    await getAuth().api.signInEmail({ body: { email: email.trim(), password }, headers: await headers() });
  } catch {
    return { error: 'No fue posible iniciar sesión. Verifique sus datos o consulte con el administrador de su empresa.' };
  }
  redirect('/');
}

export async function signOutAction(): Promise<void> {
  try { await getAuth().api.signOut({ headers: await headers() }); } catch { /* sesion ya invalida */ }
  redirect('/login');
}
