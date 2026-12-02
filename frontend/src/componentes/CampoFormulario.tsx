interface CampoFormularioProps {
  etiqueta: string;
  tipo?: 'text' | 'email' | 'password';
  valor: string;
  alCambiar: (valor: string) => void;
  minimo?: number;
  ayuda?: string;
  autoComplete?: string;
  requerido?: boolean;
  /** `name` del `<input>`: el gestor de contraseñas empareja «nueva» y «repetida» por este nombre. */
  nombre?: string;
}

/** Campo de formulario de las páginas de cuenta. Mismo marcado que `.campo` de la landing. */
export function CampoFormulario({
  etiqueta,
  tipo = 'text',
  valor,
  alCambiar,
  minimo,
  ayuda,
  autoComplete,
  requerido = true,
  nombre,
}: CampoFormularioProps) {
  return (
    <label className="campo">
      {etiqueta}
      <input
        name={nombre ?? tipo}
        type={tipo}
        required={requerido}
        minLength={minimo}
        autoComplete={autoComplete}
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
      />
      {ayuda && <span className="campo__ayuda">{ayuda}</span>}
    </label>
  );
}
