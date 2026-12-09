use demo_vr_server::{Cmd, CmdSource, EngineState, LearningPreset, StepPhase};
use redes_neuronales_rust::experiments::exp3_vocales::{CLASES, prototipo};
use redes_neuronales_rust::math::Vector;
use redes_neuronales_rust::nn::{Activation, ActivationFn};

#[test]
fn engine_pretrains_and_runs_instant_preset_plus_step_phases() {
    let mut eng = EngineState::new().expect("engine init");
    assert_eq!(eng.net.topology(), vec![25, 10, 5]);
    assert_eq!(eng.epoch, 300);
    assert!(eng.accuracy > 0.9, "accuracy was {}", eng.accuracy);
    assert_eq!(eng.mission_step, 1);
    assert!(!eng.mission_hint.is_empty());
    assert!(!eng.last_event_banner.is_empty());

    // Por defecto, preset ejecuta forward completo y entrega predicción real.
    let (snap_default, auto) = eng
        .apply_preset(CmdSource::Terminal, 0, 2, false, false, true)
        .expect("preset default");
    assert!(!auto);
    assert_eq!(snap_default.step_phase, StepPhase::Prediction);
    assert_eq!(snap_default.prediction.class_index, Some(0));
    assert!(snap_default.prediction.confidence > 0.5);
    assert!(!snap_default.top_connections.is_empty());

    // Con freeze_input=true (--paso-a-paso), congela en fase Input.
    let (snap_input, auto) = eng
        .apply_preset(CmdSource::Terminal, 0, 2, false, true, true)
        .expect("preset freeze");
    assert!(!auto);
    assert_eq!(snap_input.step_phase, StepPhase::Input);
    assert_eq!(snap_input.noise_bits, 2);
    assert_eq!(snap_input.activations[1], vec![0.0; 10]);
    assert!(snap_input.prediction.class_index.is_none());

    let snap_fwd = eng
        .apply_step_phase(CmdSource::Terminal, StepPhase::Forward, false)
        .expect("forward");
    assert_eq!(snap_fwd.step_phase, StepPhase::Forward);
    assert!(!snap_fwd.top_connections.is_empty());
    assert!(snap_fwd.prediction.class_index.is_some());

    let snap_bp = eng
        .apply_step_phase(CmdSource::Terminal, StepPhase::LossBackprop, false)
        .expect("backprop");
    assert_eq!(snap_bp.step_phase, StepPhase::LossBackprop);
    assert!(snap_bp.prediction.loss.is_some());

    let snap_pred = eng
        .apply_step_phase(CmdSource::Terminal, StepPhase::Prediction, false)
        .expect("prediction");
    assert_eq!(snap_pred.step_phase, StepPhase::Prediction);
    assert_eq!(snap_pred.prediction.class_index, Some(0));
}

#[test]
fn engine_mission_vr_events_reset_and_train_batch() {
    let mut eng = EngineState::new().expect("engine init");
    let pixels_u = prototipo(4).into_vec();
    let snap = eng.apply_infer(CmdSource::Monitor, pixels_u).expect("infer");
    assert_eq!(snap.prediction.class_index, Some(4));
    assert_eq!(snap.prediction.label.as_deref(), Some("U"));

    let snap_m = eng
        .apply_mission_step(CmdSource::Monitor, 3)
        .expect("mission step 3");
    assert_eq!(snap_m.mission_step, 3);
    assert!(snap_m.mission_hint.contains("3/4"));

    assert!(eng.apply_mission_step(CmdSource::Monitor, 5).is_err());

    let snap_vr = eng
        .apply_vr_event(
            CmdSource::Vr,
            "pixel_toggle".into(),
            "el píxel (2,3)".into(),
        )
        .expect("vr event");
    assert!(snap_vr.last_event_banner.contains("el píxel (2,3)"));
    assert!(snap_vr.last_event_banner.contains("µs"));

    let snap_reset = eng
        .apply_reset(CmdSource::Terminal, 8, 99, true)
        .expect("reset");
    assert_eq!(snap_reset.topology, vec![25, 8, 5]);
    assert_eq!(snap_reset.epoch, 0);
    assert!(snap_reset.weights.is_some());

    eng.prepare_training(CmdSource::Terminal, 0.5, 50, 8, 99, false, true)
        .expect("prepare training");
    eng.run_training_batch(50).expect("train batch");
    assert_eq!(eng.epoch, 50);
    assert_eq!(eng.mse_history.len(), 50);
}

#[test]
fn engine_ablation_zeroes_hidden_activation_and_updates_tolerance_note() {
    let mut eng = EngineState::new().expect("engine init");
    let (snap_clean, _) = eng
        .apply_preset(CmdSource::Terminal, 0, 0, false, false, true)
        .expect("preset A");
    assert!(snap_clean.lesioned_hidden.is_empty());
    assert!(snap_clean.fault_tolerance_note.contains("0/10"));

    // Apagar neurona oculta 3 y validar matemática exacta contra Layer::compute.
    let snap_lesion = eng
        .apply_toggle_lesion(CmdSource::Vr, 1, 3)
        .expect("toggle lesion 3");
    assert_eq!(snap_lesion.lesioned_hidden, vec![3]);
    assert_eq!(snap_lesion.activations[1][3], 0.0);
    assert_eq!(snap_lesion.deltas[0][3], 0.0);
    assert!(snap_lesion.hidden_inspect[3].lesioned);
    assert_eq!(snap_lesion.hidden_inspect[3].activation, 0.0);
    assert!(
        snap_lesion
            .top_connections
            .iter()
            .filter(|c| c.from_layer == 1 && c.from_idx == 3)
            .all(|c| c.contribution == 0.0)
    );

    let x = Vector::new(snap_lesion.pixels.clone());
    let layers = eng.net.layers();
    let mut expected_a1 = layers[0].compute(&x).expect("layer0 compute");
    expected_a1.as_mut_slice()[3] = 0.0;
    let expected_out = layers[1].compute(&expected_a1).expect("layer1 compute");
    for (got, exp) in snap_lesion
        .prediction
        .probabilities
        .iter()
        .zip(expected_out.as_slice())
    {
        assert!((got - exp).abs() < 1e-12);
    }

    // Apagar la mayoría de neuronas para provocar daño crítico observable.
    for idx in [0, 1, 2, 4, 5, 6, 7, 8] {
        eng.apply_toggle_lesion(CmdSource::Vr, 1, idx)
            .expect("toggle lesion");
    }
    let snap_crit = eng
        .apply_toggle_lesion(CmdSource::Vr, 1, 9)
        .expect("toggle lesion 9");
    assert_eq!(snap_crit.lesioned_hidden.len(), 10);
    assert!(
        snap_crit.fault_tolerance_note.contains("Daño crítico"),
        "unexpected note: {}",
        snap_crit.fault_tolerance_note
    );

    // Validaciones de rango y capa.
    assert!(eng.apply_toggle_lesion(CmdSource::Terminal, 0, 0).is_err());
    assert!(eng.apply_toggle_lesion(CmdSource::Terminal, 1, 10).is_err());

    // Sanar todas las neuronas restaura exactitud y activaciones.
    let snap_healed = eng
        .apply_clear_lesions(CmdSource::Terminal)
        .expect("clear lesions");
    assert!(snap_healed.lesioned_hidden.is_empty());
    assert!(snap_healed.accuracy > 0.9);
    assert_eq!(snap_healed.prediction.class_index, Some(0));
    assert!(snap_healed.fault_tolerance_note.contains("Red intacta"));
}

#[test]
fn engine_hidden_xray_receptive_fields_and_top_vowel() {
    let mut eng = EngineState::new().expect("engine init");
    let snap = eng
        .apply_inspect_neuron(CmdSource::Vr, 1, Some(4))
        .expect("inspect neuron 4");
    assert_eq!(snap.inspected_hidden, Some(4));
    assert_eq!(snap.hidden_inspect.len(), 10);

    let layers = eng.net.layers();
    let w1 = layers[0].weights();
    let z1 = layers[0].z().as_slice();
    let w2 = layers[1].weights();

    for (j, info) in snap.hidden_inspect.iter().enumerate() {
        assert_eq!(info.index, j);
        assert_eq!(info.receptive_field.len(), 25);
        assert!(
            info.receptive_field
                .iter()
                .all(|v| v.is_finite() && (-1.0..=1.0).contains(v))
        );
        let max_rf = info
            .receptive_field
            .iter()
            .map(|v| v.abs())
            .fold(0.0_f64, f64::max);
        assert!((max_rf - 1.0).abs() < 1e-12);

        let raw_row = w1.row(j).expect("w1 row");
        let max_raw = raw_row
            .as_slice()
            .iter()
            .map(|w| w.abs())
            .fold(0.0_f64, f64::max);
        for (got, &raw) in info.receptive_field.iter().zip(raw_row.as_slice()) {
            assert!((got - raw / max_raw).abs() < 1e-12);
        }

        assert!((info.z_val - z1[j]).abs() < 1e-12);
        let expected_a = Activation::Sigmoid.activate(info.z_val);
        assert!((info.activation - expected_a).abs() < 1e-12);

        let mut best_c = 0usize;
        let mut best_w = f64::NEG_INFINITY;
        for c in 0..CLASES.len() {
            let w = w2.get(c, j).expect("w2 get");
            if w > best_w {
                best_w = w;
                best_c = c;
            }
        }
        assert_eq!(info.top_vowel, CLASES[best_c].to_string());
        assert_eq!(info.top_vowel_index, best_c);
    }

    // Cerrar inspección con None.
    let snap_closed = eng
        .apply_inspect_neuron(CmdSource::Monitor, 1, None)
        .expect("close inspect");
    assert_eq!(snap_closed.inspected_hidden, None);

    // Validaciones de rango y capa.
    assert!(eng.apply_inspect_neuron(CmdSource::Vr, 2, Some(0)).is_err());
    assert!(eng.apply_inspect_neuron(CmdSource::Vr, 1, Some(10)).is_err());
}

#[test]
fn engine_learning_experiment_presets_slow_optimal_chaotic() {
    let mut eng_slow = EngineState::new().expect("init slow");
    eng_slow
        .prepare_learning_experiment(CmdSource::Monitor, LearningPreset::Slow, None, Some(0), true)
        .expect("prep slow");
    assert_eq!(eng_slow.step_phase, StepPhase::LossBackprop);
    assert!((eng_slow.alpha - 0.05).abs() < 1e-12);
    eng_slow.run_training_batch(300).expect("run slow");

    let mut eng_opt = EngineState::new().expect("init opt");
    eng_opt
        .prepare_learning_experiment(
            CmdSource::Monitor,
            LearningPreset::Optimal,
            None,
            Some(0),
            true,
        )
        .expect("prep opt");
    assert!((eng_opt.alpha - 0.50).abs() < 1e-12);
    eng_opt.run_training_batch(300).expect("run opt");

    let mut eng_chaos = EngineState::new().expect("init chaotic");
    eng_chaos
        .prepare_learning_experiment(
            CmdSource::Monitor,
            LearningPreset::Chaotic,
            None,
            Some(0),
            true,
        )
        .expect("prep chaotic");
    assert!((eng_chaos.alpha - 3.5).abs() < 1e-12);
    eng_chaos.run_training_batch(300).expect("run chaotic");

    assert!(eng_opt.mse < 0.005, "optimal mse was {}", eng_opt.mse);
    assert!((eng_opt.accuracy - 1.0).abs() < 1e-12);
    assert!(
        eng_slow.mse > eng_opt.mse,
        "slow mse {} should exceed optimal mse {}",
        eng_slow.mse,
        eng_opt.mse
    );
    let max_jump_chaos = eng_chaos
        .mse_history
        .windows(2)
        .map(|w| (w[1] - w[0]).abs())
        .fold(0.0_f64, f64::max);
    assert!(
        max_jump_chaos > 1e-4 || eng_chaos.mse > eng_opt.mse,
        "chaotic alpha=3.5 did not show expected instability/higher mse (mse={}, jump={})",
        eng_chaos.mse,
        max_jump_chaos
    );
}

#[test]
fn cmd_deserialization_supports_new_commands() {
    let c1: Cmd = serde_json::from_str(r#"{"type":"toggle_lesion","layer":1,"index":3}"#)
        .expect("toggle_lesion");
    assert!(matches!(c1, Cmd::ToggleLesion { layer: 1, index: 3, .. }));

    let c2: Cmd = serde_json::from_str(r#"{"type":"clear_lesions"}"#).expect("clear_lesions");
    assert!(matches!(c2, Cmd::ClearLesions { .. }));

    let c3: Cmd =
        serde_json::from_str(r#"{"type":"inspect_neuron","layer":1,"index":null}"#)
            .expect("inspect_neuron null");
    assert!(matches!(
        c3,
        Cmd::InspectNeuron {
            layer: 1,
            index: None,
            ..
        }
    ));

    let c4: Cmd = serde_json::from_str(r#"{"type":"learning_experiment","preset":"chaotic"}"#)
        .expect("learning_experiment");
    assert!(matches!(
        c4,
        Cmd::LearningExperiment {
            preset: LearningPreset::Chaotic,
            ..
        }
    ));
}
