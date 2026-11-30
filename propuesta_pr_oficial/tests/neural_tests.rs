//! Pruebas del núcleo neuronal y del aprendizaje (Fases 2 a 9 del documento de
//! arquitectura): neuronas, capas, red, activaciones, pérdida, gradientes,
//! optimizador y convergencia real de los experimentos.

use neural_network::learning::{gradient::Gradient, loss::MSE, optimizer::GradientDescent};
use neural_network::math::vector::Vector;
use neural_network::neural::{activation::Activacion, layer::Layer, network::Network, neuron::Neuron};

const VOCALS: [char; 5] = ['A', 'E', 'I', 'O', 'U'];
const PATTERNS: [[&str; 5]; 5] = [
    [".###.", "#...#", "#####", "#...#", "#...#"],
    ["#####", "#....", "####.", "#....", "#####"],
    ["#####", "..#..", "..#..", "..#..", "#####"],
    [".###.", "#...#", "#...#", "#...#", ".###."],
    ["#...#", "#...#", "#...#", "#...#", ".###."],
];

fn encode(pattern: &[&str; 5]) -> Vector<f32> {
    Vector::new(
        pattern
            .iter()
            .flat_map(|row| row.chars().map(|p| if p == '#' { 1.0 } else { 0.0 }))
            .collect(),
    )
}

fn argmax(v: &Vector<f32>) -> usize {
    v.as_slice()
        .iter()
        .enumerate()
        .max_by(|(_, a), (_, b)| a.total_cmp(b))
        .map(|(i, _)| i)
        .unwrap_or(0)
}

#[test]
fn neurona_calcula_suma_ponderada() {
    // z = (1·2) + (3·(−1)) + ((−2)·0.5) + 0.25 = 2 − 3 − 1 + 0.25 = −1.75
    let n = Neuron::new(Vector::new(vec![2.0, -1.0, 0.5]), 0.25);
    let salida = n.forward(&Vector::new(vec![1.0, 3.0, -2.0]));
    assert!((salida - (-1.75)).abs() < 1e-6);
}

#[test]
#[should_panic(expected = "dimensions must match")]
fn neurona_rechaza_dimensiones_distintas() {
    let n = Neuron::new(Vector::new(vec![1.0, 2.0]), 0.0);
    let _ = n.forward(&Vector::new(vec![1.0]));
}

#[test]
fn activaciones_y_derivadas() {
    assert!((Activacion::sigmoid(0.0) - 0.5).abs() < 1e-7);
    assert!((Activacion::sigmoid(2.0) - 0.880_797).abs() < 1e-5);
    assert!((Activacion::sigmoid(-2.0) + Activacion::sigmoid(2.0) - 1.0).abs() < 1e-6);
    // σ′(0) = σ(0)·(1 − σ(0)) = 0.25, el máximo de la derivada.
    assert!((Activacion::sigmoid_derivada(0.0) - 0.25).abs() < 1e-7);
    assert_eq!(Activacion::relu(3.0), 3.0);
    assert_eq!(Activacion::relu(-3.0), 0.0);
    assert_eq!(Activacion::relu_derivada(3.0), 1.0);
    assert_eq!(Activacion::relu_derivada(-3.0), 0.0);
}

#[test]
fn capa_aplica_cada_neurona() {
    let capa = Layer::new(vec![
        Neuron::new(Vector::new(vec![1.0, 0.0]), 0.0),
        Neuron::new(Vector::new(vec![0.0, 1.0]), 1.0),
    ]);
    let salida = capa.forward(&Vector::new(vec![2.0, 3.0]));
    assert_eq!(salida.as_slice(), &[2.0, 4.0]);
}

#[test]
fn red_encadena_capas() {
    // Capa 1: dos neuronas; capa 2: una neurona. Entrada [1, 1].
    // z1 = [1·1+0·1, 0·1+1·1] = [1, 1]; z2 = 1·1 + 1·1 + 0.5 = 2.5
    let red = Network::new(vec![
        Layer::new(vec![
            Neuron::new(Vector::new(vec![1.0, 0.0]), 0.0),
            Neuron::new(Vector::new(vec![0.0, 1.0]), 0.0),
        ]),
        Layer::new(vec![Neuron::new(Vector::new(vec![1.0, 1.0]), 0.5)]),
    ]);
    let salida = red.forward(&Vector::new(vec![1.0, 1.0]));
    assert_eq!(salida.as_slice(), &[2.5]);
}

#[test]
#[should_panic(expected = "at least one layer")]
fn red_requiere_al_menos_una_capa() {
    let _ = Network::new(vec![]).forward(&Vector::new(vec![1.0]));
}

#[test]
fn mse_y_su_derivada() {
    // E = ((5−6)² + (1−0)²)/2 = 1.0 ; ∂E/∂ŷ = [2(5−6)/2, 2(1−0)/2] = [−1, 1]
    let e = MSE::calculate(&[5.0, 1.0], &[6.0, 0.0]);
    assert!((e - 1.0).abs() < 1e-6);
    let d = MSE::derivate(&[5.0, 1.0], &[6.0, 0.0]);
    assert!((d[0] - (-1.0)).abs() < 1e-6);
    assert!((d[1] - 1.0).abs() < 1e-6);
}

#[test]
fn gradientes_de_pesos_y_bias() {
    // ∂E/∂wᵢ = δ·xᵢ ; ∂E/∂b = δ
    let gw = Gradient::weights(0.5, &[2.0, -4.0]);
    assert_eq!(gw, vec![1.0, -2.0]);
    assert_eq!(Gradient::bias(0.5), 0.5);
}

#[test]
fn descenso_de_gradiente_actualiza() {
    // w′ = w − α·∇w = 1 − 0.1·2 = 0.8 ; b′ = b − α·∇b = 0.5 − 0.1·(−3) = 0.8
    let opt = GradientDescent::new(0.1);
    let mut w = vec![1.0];
    opt.update_weights(&mut w, &[2.0]);
    assert!((w[0] - 0.8).abs() < 1e-6);
    let mut b = 0.5;
    opt.update_bias(&mut b, -3.0);
    assert!((b - 0.8).abs() < 1e-6);
}

#[test]
fn aprende_la_relacion_lineal_y_2x() {
    // Integración (Fase 5): una neurona lineal con pesos nulos converge a w≈2, b≈0.
    let inputs = [1.0, 2.0, 3.0, 4.0, 7.0, 8.0];
    let targets = [2.0, 4.0, 6.0, 8.0, 14.0, 16.0];
    let mut neuron = Neuron::new(Vector::zeros(1), 0.0);
    let optimizer = GradientDescent::new(0.02);
    let loss_inicial = MSE::calculate(
        &inputs.iter().map(|&x| neuron.forward(&Vector::new(vec![x]))).collect::<Vec<_>>(),
        &targets,
    );
    for _ in 0..2_000 {
        let mut wg = vec![0.0];
        let mut bg = 0.0;
        for (&x, &t) in inputs.iter().zip(&targets) {
            let p = neuron.forward(&Vector::new(vec![x]));
            let g = MSE::derivate(&[p], &[t])[0] / inputs.len() as f32;
            wg[0] += Gradient::weights(g, &[x])[0];
            bg += Gradient::bias(g);
        }
        optimizer.update_weights(neuron.weights_mut().as_mut_slice(), &wg);
        optimizer.update_bias(neuron.bias_mut(), bg);
    }
    let loss_final = MSE::calculate(
        &inputs.iter().map(|&x| neuron.forward(&Vector::new(vec![x]))).collect::<Vec<_>>(),
        &targets,
    );
    assert!(loss_final < loss_inicial, "el error debe descender");
    assert!(loss_final < 1e-9, "la red debe converger a y = 2x");
    assert!((neuron.weights().get(0) - 2.0).abs() < 1e-3);
}

#[test]
fn sigmoid_aprende_falso_y_verdadero() {
    // Integración (experimento booleano): P(verdadero|1) crece y P(verdadero|0) cae.
    let mut neuron = Neuron::new(Vector::zeros(1), 0.0);
    let optimizer = GradientDescent::new(0.5);
    let samples = [(0.0_f32, 0.0_f32), (1.0, 1.0)];
    for _ in 0..250 {
        let mut wg = 0.0;
        let mut bg = 0.0;
        for &(x, y) in &samples {
            let p = Activacion::sigmoid(neuron.forward(&Vector::new(vec![x])));
            let e = (p - y) / samples.len() as f32;
            wg += e * x;
            bg += e;
        }
        optimizer.update_weights(neuron.weights_mut().as_mut_slice(), &[wg]);
        optimizer.update_bias(neuron.bias_mut(), bg);
    }
    let p0 = Activacion::sigmoid(neuron.forward(&Vector::new(vec![0.0])));
    let p1 = Activacion::sigmoid(neuron.forward(&Vector::new(vec![1.0])));
    assert!(p0 < 0.5 && p1 > 0.5, "0 debe clasificarse falso y 1 verdadero");
}

#[test]
fn capa_softmax_reconoce_las_cinco_vocales() {
    // Integración (Fase 9): tras el entrenamiento, cada patrón 5×5 activa su neurona.
    let samples: Vec<Vector<f32>> = PATTERNS.iter().map(encode).collect();
    let neurons = (0..VOCALS.len()).map(|_| Neuron::new(Vector::zeros(25), 0.0)).collect();
    let mut layer = Layer::new(neurons);
    let optimizer = GradientDescent::new(0.3);
    for _ in 0..500 {
        let mut wg = vec![vec![0.0_f32; 25]; VOCALS.len()];
        let mut bg = vec![0.0_f32; VOCALS.len()];
        for (idx, sample) in samples.iter().enumerate() {
            let logits = layer.forward(sample);
            let max = logits.as_slice().iter().copied().fold(f32::NEG_INFINITY, f32::max);
            let exps: Vec<f32> = logits.as_slice().iter().map(|v| (v - max).exp()).collect();
            let suma: f32 = exps.iter().sum();
            for (output, &ex) in exps.iter().enumerate() {
                let p = ex / suma;
                let target = if output == idx { 1.0 } else { 0.0 };
                let e = (p - target) / samples.len() as f32;
                for (total, g) in wg[output].iter_mut().zip(Gradient::weights(e, sample.as_slice())) {
                    *total += g;
                }
                bg[output] += Gradient::bias(e);
            }
        }
        for (output, neuron) in layer.neurons_mut().iter_mut().enumerate() {
            optimizer.update_weights(neuron.weights_mut().as_mut_slice(), &wg[output]);
            optimizer.update_bias(neuron.bias_mut(), bg[output]);
        }
    }
    for (idx, sample) in samples.iter().enumerate() {
        assert_eq!(argmax(&layer.forward(sample)), idx, "la vocal {} debe ganar", VOCALS[idx]);
    }
}
