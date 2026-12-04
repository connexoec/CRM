import { ROLES, type Rol } from '@/types/domain';

/**
 * Alta de personas y claves. Lógica pura, sin red: la usan el formulario, la demo y la contraseña nueva.
 * La Edge Function `admin-usuarios` repite las reglas del alta (correo, nombre, rol) en el servidor:
 * si cambias una, cámbiala allí también.
 */

/** Roles que se pueden asignar al dar de alta: todos menos CEO (el primero lo fija la base; los demás no se crean desde la app). */
export const ROLES_ASIGNABLES: Rol[] = ROLES.filter((r) => r !== 'CEO');

export const RE_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface NuevoUsuario {
  email: string;
  nombre: string;
  rol: Rol;
  /** Si entra ya activa o espera a que Dirección General la active. */
  activo: boolean;
}

/** Limpia el nombre igual que la función del servidor: sin caracteres de control y con espacios colapsados. */
export function limpiarNombre(nombre: string): string {
  // eslint-disable-next-line no-control-regex
  return nombre.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Devuelve el primer problema del alta (en español, listo para mostrar) o `null` si está bien. */
export function validarNuevoUsuario(input: NuevoUsuario): string | null {
  const email = input.email.trim();
  if (!RE_CORREO.test(email) || email.length > 254) return 'El correo no es válido.';
  const nombre = limpiarNombre(input.nombre);
  if (nombre.length < 2 || nombre.length > 80) return 'El nombre debe tener entre 2 y 80 caracteres.';
  if (!ROLES_ASIGNABLES.includes(input.rol)) return 'Elige un rol válido.';
  return null;
}

/** Largo mínimo de una contraseña elegida por la persona (la temporal que genera el servidor ya lo cumple). */
export const CLAVE_MIN = 10;

/** Devuelve el primer problema de una contraseña nueva o `null` si sirve. */
export function validarClaveNueva(clave: string, email?: string): string | null {
  if (clave.length < CLAVE_MIN) return `Usa al menos ${CLAVE_MIN} caracteres.`;
  if (clave.length > 72) return 'Usa como máximo 72 caracteres.';
  if (!/[a-zA-Z]/.test(clave) || !/\d/.test(clave)) return 'Combina letras y números.';
  const usuario = email?.split('@')[0]?.toLowerCase();
  if (usuario && usuario.length >= 4 && clave.toLowerCase().includes(usuario)) return 'No uses tu correo dentro de la contraseña.';
  return null;
}

/** Clave temporal de la demo: mismo formato que la del servidor (solo para que se vea igual; en la demo no se usa para entrar). */
export function claveTemporalDemo(): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const limite = 256 - (256 % alfabeto.length);
  for (;;) {
    let c = '';
    while (c.length < 15) {
      const b = new Uint8Array(32);
      crypto.getRandomValues(b);
      for (const x of b) if (x < limite && c.length < 15) c += alfabeto[x % alfabeto.length];
    }
    if (/[A-Z]/.test(c) && /[a-z]/.test(c) && /[2-9]/.test(c)) return `${c.slice(0, 5)}-${c.slice(5, 10)}-${c.slice(10)}`;
  }
}
