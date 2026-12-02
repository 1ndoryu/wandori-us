import type { ReactNode } from 'react';

interface AvisoProps {
  tono?: 'error' | 'ok' | 'info';
  children: ReactNode;
}

/** Mensaje de estado de una página: una sola forma para error, confirmación e información. */
export function Aviso({ tono = 'info', children }: AvisoProps) {
  return (
    <p className="aviso-pagina" data-tono={tono} role={tono === 'error' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}
