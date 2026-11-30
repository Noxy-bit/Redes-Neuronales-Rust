//! Funciones de activación y sus derivadas analíticas (utilizadas en el entrenamiento).

/// Funciones de activación implementadas por el proyecto: Sigmoid y ReLU.
pub struct Activacion;

impl Activacion {
    /// ReLU: `f(z) = z` si `z > 0`, en otro caso `0`.
    pub fn relu(value: f32) -> f32 {
        if value > 0.0 { value } else { 0.0 }
    }

    /// Derivada de ReLU: `1` si `z > 0`, en otro caso `0`
    /// (en `z = 0` se adopta la subderivada 0).
    pub fn relu_derivada(value: f32) -> f32 {
        if value > 0.0 { 1.0 } else { 0.0 }
    }

    /// Sigmoid: `σ(z) = 1 / (1 + e^(−z))`, con rango `(0, 1)`.
    pub fn sigmoid(value: f32) -> f32 {
        1.0 / (1.0 + (-value).exp())
    }

    /// Derivada de Sigmoid escrita con su propia salida: `σ(z)·(1 − σ(z))`.
    pub fn sigmoid_derivada(value: f32) -> f32 {
        let s = Self::sigmoid(value);
        s * (1.0 - s)
    }
}
