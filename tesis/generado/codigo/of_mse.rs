pub fn calculate(prediction: &[f32], target: &[f32]) -> f32 {
    assert_eq!(
        prediction.len(),
        target.len(),
        "prediction and target must have the same length"
    );

    assert!(!prediction.is_empty(), "Vectors cannot be empty");

    let mut sum = 0.0;

    for i in 0..prediction.len() {
        let error = prediction[i] - target[i];
        sum += error * error;
    }
    sum / prediction.len() as f32
}
