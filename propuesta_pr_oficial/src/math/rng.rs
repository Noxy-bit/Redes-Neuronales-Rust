//! Generador pseudoaleatorio propio (xorshift32), implementado solo con `std`.
//!
//! El proyecto no depende del crate `rand`: un generador pequeño y explícito
//! mantiene el binario auditable, elimina la única dependencia externa y hace
//! los resultados reproducibles, porque la semilla es parte del API público.

/// PRNG xorshift32 de George Marsaglia: `x ^= x << 13; x ^= x >> 17; x ^= x << 5`.
///
/// Período `2^32 − 1`. Determinista: la misma semilla produce la misma secuencia.
pub struct Rng {
    state: u32,
}

impl Rng {
    /// Crea el generador desde `seed` (el estado cero es absorbente, por lo que
    /// la semilla 0 se corrige a una constante distinta de cero).
    pub fn new(seed: u64) -> Self {
        let state = seed as u32;
        Rng { state: if state == 0 { 0x9E37_79B9 } else { state } }
    }

    /// Siguiente entero pseudoaleatorio de 32 bits.
    pub fn next_u32(&mut self) -> u32 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.state = x;
        x
    }

    /// Flotante uniforme en `[0, 1)` con 24 bits de mantisa.
    pub fn next_f32(&mut self) -> f32 {
        (self.next_u32() >> 8) as f32 / 16_777_216.0
    }

    /// Flotante uniforme en `[low, high)`.
    pub fn uniform(&mut self, low: f32, high: f32) -> f32 {
        low + (high - low) * self.next_f32()
    }
}
