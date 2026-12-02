import { ErrorApi } from './api/cliente';

/**
 * Traduce los códigos del contrato a frases para la usuaria. El `detalle` del backend está en español y a veces
 * es demasiado técnico; solo se usa como último recurso. Los códigos son los de `SORFELD/src/error.rs`.
 */
export function traducirErrorApi(err: unknown, porDefecto = 'Something went wrong. Try again.'): string {
  if (!(err instanceof ErrorApi)) return porDefecto;
  switch (err.codigo) {
    case 'BAD_CREDENTIALS':
      return 'Wrong email or password.';
    case 'EMAIL_NOT_VERIFIED':
      return 'Confirm your email first. We sent you a link when you created the account.';
    case 'DEVICE_LIMIT_REACHED':
      return 'You already have 3 devices active. Remove one from your account and try again.';
    case 'TRIAL_ALREADY_USED_ON_DEVICE':
      return 'This computer already used its free trial. Subscribe to activate it.';
    case 'DEVICE_REVOKED':
      return 'This device was removed from your account. Activate it again.';
    case 'SUBSCRIPTION_REQUIRED':
      return 'Your trial has ended. Subscribe to keep using the plugin.';
    case 'DEVICE_UNKNOWN':
      return 'This device is not linked to your account. Activate it again from the plugin.';
    case 'NOT_FOUND':
      return 'Not found.';
    default:
      if (err.estado === 429) return 'Too many attempts. Wait a minute and try again.';
      if (err.estado >= 500) return 'The server had a problem. Try again in a moment.';
      return err.detalle || porDefecto;
  }
}
