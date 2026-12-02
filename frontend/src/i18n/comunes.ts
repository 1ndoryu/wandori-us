/** Textos que comparten la navegación y varias páginas. Cada página añade los suyos al lado de su uso. */
export const COMUNES = {
  en: {
    precio: 'Price',
    descargas: 'Downloads',
    cuenta: 'Account',
    entrar: 'Login',
    registrarse: 'Create Account',
    empezarPrueba: 'Start trial',
    salir: 'Logout',
    volverAlInicio: 'Back to SORFELD',
    noEncontrada: 'Page not found',
    noHayNada: 'There is nothing at',
    cargandoCuenta: 'Loading your account…',
    yendoAEntrar: 'Taking you to sign in…',
    cargandoVersiones: 'Loading releases…',
    sinVersiones: 'No versions published yet.',
    errorGenerico: 'Something went wrong. Try again.',
    errorConexion: 'Connection error. Try again.',
    clavesDistintas: 'The two passwords do not match.',
    alMenos8: 'At least 8 characters.',
    email: 'Email',
    clave: 'Password',
    repetirClave: 'Repeat password',
    cambios: 'Changelog',
    terminos: 'Terms',
    privacidad: 'Privacy',
    reembolsos: 'Refunds',
  },
  es: {
    precio: 'Precio',
    descargas: 'Descargas',
    cuenta: 'Cuenta',
    entrar: 'Entrar',
    registrarse: 'Crear cuenta',
    empezarPrueba: 'Empezar prueba',
    salir: 'Salir',
    volverAlInicio: 'Volver a SORFELD',
    noEncontrada: 'Página no encontrada',
    noHayNada: 'No hay nada en',
    cargandoCuenta: 'Cargando tu cuenta…',
    yendoAEntrar: 'Llevándote a entrar…',
    cargandoVersiones: 'Cargando versiones…',
    sinVersiones: 'Todavía no hay versiones publicadas.',
    errorGenerico: 'Algo salió mal. Inténtalo otra vez.',
    errorConexion: 'Error de conexión. Inténtalo otra vez.',
    clavesDistintas: 'Las dos contraseñas no coinciden.',
    alMenos8: 'Al menos 8 caracteres.',
    email: 'Correo',
    clave: 'Contraseña',
    repetirClave: 'Repite la contraseña',
    cambios: 'Cambios',
    terminos: 'Términos',
    privacidad: 'Privacidad',
    reembolsos: 'Reembolsos',
  },
};

/**
 * Sin `as const`: los dos idiomas tienen las mismas claves y valores `string`, y así el tipo es uno solo. Con
 * literales distintos por idioma, `COMUNES[idioma]` se volvería una unión y fundirla con el diccionario de una
 * página colapsaba a `never`.
 */
export type Comunes = typeof COMUNES['en'];
