pub fn update_weights(
    &self,
    weights: &mut [f32],
    gradients: &[f32],
) {
    assert_eq!(
        weights.len(),
        gradients.len(),
        "Weights and gradients must have the same length"
    );

    for i in 0..weights.len() {
        weights[i] -= self.learning_rate * gradients[i];
    }
}
