//! Función de pérdida: error cuadrático medio (MSE) y su derivada.

/// Error cuadrático medio: `E = (1/n)·Σᵢ(ŷᵢ − yᵢ)²`.
pub struct MSE;

impl MSE {
    /// Calcula el MSE entre `prediction` y `target`.  O(n).
    pub fn calculate(prediction: &[f32], target: &[f32]) -> f32 {
        assert_eq!(
            prediction.len(),
            target.len(),
            "prediction and target must have the same length"
        );
        assert!(!prediction.is_empty(), "Vectors cannot be empty");

        let sum: f32 = prediction.iter().zip(target).map(|(p, t)| (p - t) * (p - t)).sum();
        sum / prediction.len() as f32
    }

    /// Derivada del MSE respecto a cada predicción: `∂E/∂ŷᵢ = 2·(ŷᵢ − yᵢ)/n`.
    pub fn derivate(prediction: &[f32], target: &[f32]) -> Vec<f32> {
        assert_eq!(
            prediction.len(),
            target.len(),
            "Prediction and target must have the same length"
        );
        assert!(!prediction.is_empty(), "Vectors cannot be empty");

        let n = prediction.len() as f32;
        prediction.iter().zip(target).map(|(p, t)| 2.0 * (p - t) / n).collect()
    }
}
