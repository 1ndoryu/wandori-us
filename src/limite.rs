// Límite de intentos por IP en memoria. Es la primera barrera contra fuerza bruta
// en login/registro/reset; no sustituye a un WAF ni a la cuota de Stripe, pero un
// solo proceso y un mapa acotado bastan para el MVP y no añaden Redis.

use dashmap::DashMap;
use std::net::IpAddr;
use std::time::{Duration, Instant};

/// Ventana deslizante simple: cada IP guarda el inicio de su ventana y cuántos
/// intentos lleva. Al pasar la ventana, se reinicia sola.
pub struct Limite {
    intentos: DashMap<IpAddr, (Instant, u32)>,
    max_por_ventana: u32,
    ventana: Duration,
}

impl Limite {
    pub fn nuevo() -> Self {
        Self { intentos: DashMap::new(), max_por_ventana: 20, ventana: Duration::from_secs(600) }
    }

    /// Devuelve `false` cuando la IP ya agotó su ventana. El mapa no crece sin
    /// tope: al llegar a 10 000 entradas se vacía lo caducado.
    pub fn permite(&self, ip: IpAddr) -> bool {
        let ahora = Instant::now();
        if self.intentos.len() > 10_000 {
            self.intentos.retain(|_, (inicio, _)| ahora.duration_since(*inicio) < self.ventana);
        }
        let mut entrada = self.intentos.entry(ip).or_insert((ahora, 0));
        if ahora.duration_since(entrada.0) >= self.ventana {
            *entrada = (ahora, 1);
            return true;
        }
        entrada.1 += 1;
        entrada.1 <= self.max_por_ventana
    }
}
