import { ErrorApi } from './api/cliente';
import type { Idioma } from './adapters/idioma';

/**
 * Traduce los códigos del contrato a frases para la usuaria. El `detalle` del backend está en español y a veces
 * es demasiado técnico; solo se usa como último recurso. Los códigos son los de `WANDORIUS/src/error.rs`.
 */
const MENSAJES: Record<Idioma, Record<string, string>> = {
  en: {
    BAD_CREDENTIALS: 'Wrong email or password.',
    EMAIL_NOT_VERIFIED: 'Confirm your email first. We sent you a link when you created the account.',
    DEVICE_LIMIT_REACHED: 'You already have 3 devices active. Remove one from your account and try again.',
    TRIAL_ALREADY_USED_ON_DEVICE: 'This computer already used its free trial. Subscribe to activate it.',
    DEVICE_REVOKED: 'This device was removed from your account. Activate it again.',
    SUBSCRIPTION_REQUIRED: 'Your trial has ended. Subscribe to keep using the plugin.',
    DEVICE_UNKNOWN: 'This device is not linked to your account. Activate it again from the plugin.',
    NOT_FOUND: 'Not found.',
  },
  es: {
    BAD_CREDENTIALS: 'Correo o contraseña incorrectos.',
    EMAIL_NOT_VERIFIED: 'Confirma tu correo primero. Te enviamos un enlace al crear la cuenta.',
    DEVICE_LIMIT_REACHED: 'Ya tienes 3 equipos activos. Quita uno desde tu cuenta e inténtalo otra vez.',
    TRIAL_ALREADY_USED_ON_DEVICE: 'Este equipo ya usó su prueba gratuita. Suscríbete para activarlo.',
    DEVICE_REVOKED: 'Este equipo se quitó de tu cuenta. Actívalo otra vez.',
    SUBSCRIPTION_REQUIRED: 'Tu prueba terminó. Suscríbete para seguir usando el plugin.',
    DEVICE_UNKNOWN: 'Este equipo no está vinculado a tu cuenta. Actívalo otra vez desde el plugin.',
    NOT_FOUND: 'No encontrado.',
  },
};

export function traducirErrorApi(err: unknown, idioma: Idioma, porDefecto?: string): string {
  const defecto =
    porDefecto ?? (idioma === 'es' ? 'Algo salió mal. Inténtalo otra vez.' : 'Something went wrong. Try again.');
  if (!(err instanceof ErrorApi)) return defecto;
  const propio = MENSAJES[idioma][err.codigo];
  if (propio) return propio;
  if (err.estado === 429) {
    return idioma === 'es' ? 'Demasiados intentos. Espera un minuto.' : 'Too many attempts. Wait a minute and try again.';
  }
  if (err.estado >= 500) {
    return idioma === 'es' ? 'El servidor falló. Inténtalo en un momento.' : 'The server had a problem. Try again in a moment.';
  }
  return err.detalle || defecto;
}
