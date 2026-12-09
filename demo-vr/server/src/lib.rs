//! Motor de estado y protocolo JSON para la demo educativa VR + Monitor.
//!
//! Toda la aritmética neuronal (forward, backward, update, MSE y generación de ruido)
//! delega directamente en el crate oficial [`redes_neuronales_rust`].

use redes_neuronales_rust::experiments::exp3_vocales::{
    CLASES, Configuracion, Dataset, PIXELES, a_vectores, con_ruido, construir_dataset, crear_red,
    prototipo,
};
use redes_neuronales_rust::experiments::{SEMILLA_POR_DEFECTO, exactitud_argmax};
use redes_neuronales_rust::math::{Rng, Vector};
use redes_neuronales_rust::nn::Network;
use serde::{Deserialize, Serialize};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

const TOP_CONNECTIONS_LIMIT: usize = 36;
const DEFAULT_HIDDEN: usize = 10;
const DEFAULT_ALPHA: f64 = 0.5;
const PRETRAIN_EPOCHS: usize = 300;
const HIDDEN_LAYER_INDEX: usize = 1;

/// Origen de un comando o snapshot para mostrar trazabilidad en la demo.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CmdSource {
    Terminal,
    Monitor,
    Vr,
}

/// Fases del modo educativo paso a paso.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StepPhase {
    Input,
    Forward,
    LossBackprop,
    Prediction,
}

/// Presets educativos para demostrar el efecto de la tasa de aprendizaje `α`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LearningPreset {
    Slow,
    Optimal,
    Chaotic,
}

impl LearningPreset {
    /// Devuelve `(alpha, epochs_por_defecto, delay_ms_por_defecto, etiqueta_es, resumen)`.
    pub fn config(self) -> (f64, usize, u64, &'static str, &'static str) {
        match self {
            LearningPreset::Slow => (0.05, 300, 40, "lento", "Aprendizaje lento (α = 0.05)"),
            LearningPreset::Optimal => (0.50, 300, 40, "óptimo", "Convergencia óptima (α = 0.50)"),
            LearningPreset::Chaotic => (3.5, 300, 40, "caótico", "Régimen caótico/oscilatorio (α = 3.50)"),
        }
    }
}

/// Comandos aceptados por `WS /ws` y `POST /api/cmd`.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Cmd {
    Preset {
        #[serde(default)]
        source: Option<CmdSource>,
        vocal: usize,
        #[serde(default)]
        noise_bits: usize,
        #[serde(default)]
        auto_step: bool,
        #[serde(default, alias = "paso_a_paso")]
        freeze_input: bool,
    },
    Infer {
        #[serde(default)]
        source: Option<CmdSource>,
        pixels: Vec<f64>,
    },
    StepPhase {
        #[serde(default)]
        source: Option<CmdSource>,
        phase: StepPhase,
    },
    TrainStart {
        #[serde(default)]
        source: Option<CmdSource>,
        #[serde(default = "default_alpha")]
        alpha: f64,
        #[serde(default = "default_epochs")]
        epochs: usize,
        #[serde(default = "default_hidden")]
        hidden: usize,
        #[serde(default = "default_seed")]
        seed: u64,
        #[serde(default = "default_delay_ms")]
        delay_ms: u64,
        #[serde(default)]
        reset_first: bool,
    },
    Reset {
        #[serde(default)]
        source: Option<CmdSource>,
        #[serde(default = "default_hidden")]
        hidden: usize,
        #[serde(default = "default_seed")]
        seed: u64,
    },
    MissionStep {
        #[serde(default)]
        source: Option<CmdSource>,
        step: u8,
    },
    VrEvent {
        #[serde(default)]
        source: Option<CmdSource>,
        action: String,
        #[serde(default)]
        detail: String,
    },
    #[serde(alias = "auto_demo")]
    DemoScript {
        #[serde(default)]
        source: Option<CmdSource>,
    },
    ToggleLesion {
        #[serde(default)]
        source: Option<CmdSource>,
        #[serde(default = "default_hidden_layer")]
        layer: usize,
        index: usize,
    },
    ClearLesions {
        #[serde(default)]
        source: Option<CmdSource>,
    },
    InspectNeuron {
        #[serde(default)]
        source: Option<CmdSource>,
        #[serde(default = "default_hidden_layer")]
        layer: usize,
        #[serde(default)]
        index: Option<usize>,
    },
    LearningExperiment {
        #[serde(default)]
        source: Option<CmdSource>,
        preset: LearningPreset,
        #[serde(default)]
        epochs: Option<usize>,
        #[serde(default)]
        delay_ms: Option<u64>,
    },
}

fn default_alpha() -> f64 {
    DEFAULT_ALPHA
}
fn default_epochs() -> usize {
    PRETRAIN_EPOCHS
}
fn default_hidden() -> usize {
    DEFAULT_HIDDEN
}
fn default_seed() -> u64 {
    SEMILLA_POR_DEFECTO
}
fn default_delay_ms() -> u64 {
    40
}
fn default_hidden_layer() -> usize {
    HIDDEN_LAYER_INDEX
}

impl Cmd {
    /// Resuelve el origen efectivo aplicando el valor por defecto según transporte.
    pub fn resolved_source(&self, fallback: CmdSource) -> CmdSource {
        match self {
            Cmd::VrEvent { source, .. } => source.unwrap_or(CmdSource::Vr),
            Cmd::Preset { source, .. }
            | Cmd::Infer { source, .. }
            | Cmd::StepPhase { source, .. }
            | Cmd::TrainStart { source, .. }
            | Cmd::Reset { source, .. }
            | Cmd::MissionStep { source, .. }
            | Cmd::DemoScript { source }
            | Cmd::ToggleLesion { source, .. }
            | Cmd::ClearLesions { source }
            | Cmd::InspectNeuron { source, .. }
            | Cmd::LearningExperiment { source, .. } => source.unwrap_or(fallback),
        }
    }
}

/// Sinapsis relevante para animar flujo de señales en 3D sin saturar la escena.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionInfo {
    pub from_layer: usize,
    pub from_idx: usize,
    pub to_layer: usize,
    pub to_idx: usize,
    pub weight: f64,
    pub signal: f64,
    pub contribution: f64,
}

/// Resumen de predicción y pérdida actual.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionInfo {
    pub class_index: Option<usize>,
    pub label: Option<String>,
    pub probabilities: Vec<f64>,
    pub confidence: f64,
    pub margin: f64,
    pub target_index: Option<usize>,
    pub target_label: Option<String>,
    pub loss: Option<f64>,
}

/// Pesos y sesgos de una capa densa.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LayerWeights {
    pub rows: usize,
    pub cols: usize,
    pub weights: Vec<Vec<f64>>,
    pub biases: Vec<f64>,
}

/// Carga completa de pesos actuales de la red.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeightsPayload {
    pub version: u64,
    pub layers: Vec<LayerWeights>,
}

/// Radiografía matemática de una neurona oculta para inspección de Rayos X.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HiddenNeuronInspect {
    pub index: usize,
    pub lesioned: bool,
    pub receptive_field: Vec<f64>,
    pub bias: f64,
    pub z_val: f64,
    pub activation: f64,
    pub top_vowel: String,
    pub top_vowel_index: usize,
    pub top_vowel_weight: f64,
    pub output_weights: Vec<f64>,
}

/// Snapshot completo transmitido por WebSocket y HTTP.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Snapshot {
    #[serde(rename = "type")]
    pub msg_type: String,
    pub seq: u64,
    pub timestamp_ms: u128,
    pub source: CmdSource,
    pub step_phase: StepPhase,
    pub equation_note: String,
    pub infer_us: u64,
    pub mission_step: u8,
    pub mission_hint: String,
    pub last_event_banner: String,
    pub is_auto_demo: bool,
    pub lesioned_hidden: Vec<usize>,
    pub fault_tolerance_note: String,
    pub inspected_hidden: Option<usize>,
    pub hidden_inspect: Vec<HiddenNeuronInspect>,
    pub topology: Vec<usize>,
    pub labels: Vec<String>,
    pub alpha: f64,
    pub hidden: usize,
    pub seed: u64,
    pub epoch: usize,
    pub mse: f64,
    pub accuracy: f64,
    pub is_training: bool,
    pub weights_version: u64,
    pub pixels: Vec<f64>,
    pub noise_bits: usize,
    pub activations: Vec<Vec<f64>>,
    pub deltas: Vec<Vec<f64>>,
    pub top_connections: Vec<ConnectionInfo>,
    pub mse_history: Vec<f64>,
    pub prediction: PredictionInfo,
    pub weights: Option<WeightsPayload>,
}

/// Estado en memoria del motor neuronal compartido por todos los clientes.
pub struct EngineState {
    pub net: Network,
    pub dataset: Dataset,
    pub train_xs: Vec<Vector>,
    pub train_ys: Vec<Vector>,
    pub alpha: f64,
    pub hidden: usize,
    pub seed: u64,
    pub epoch: usize,
    pub mse: f64,
    pub accuracy: f64,
    pub mse_history: Vec<f64>,
    pub is_training: bool,
    pub is_auto_demo: bool,
    pub lesioned_hidden: Vec<usize>,
    pub fault_tolerance_note: String,
    pub inspected_hidden: Option<usize>,
    pub weights_version: u64,
    pub seq: u64,
    pub step_phase: StepPhase,
    pub current_pixels: Vec<f64>,
    pub current_target: Option<usize>,
    pub noise_bits: usize,
    pub last_loss: Option<f64>,
    pub infer_us: u64,
    pub mission_step: u8,
    pub mission_hint: String,
    pub last_event_banner: String,
    pub equation_note: String,
    pub source: CmdSource,
    noise_counter: u64,
    pub active_job_id: u64,
}

impl EngineState {
    /// Inicializa y pre-entrena la red `25 → 10 → 5` con el dataset oficial de vocales.
    pub fn new() -> Result<Self, String> {
        let cfg = Configuracion {
            epocas: PRETRAIN_EPOCHS,
            alpha: DEFAULT_ALPHA,
            ocultas: DEFAULT_HIDDEN,
            semilla: SEMILLA_POR_DEFECTO,
            ..Configuracion::default()
        };
        let dataset = construir_dataset(&cfg);
        let (train_xs, train_ys) = a_vectores(&dataset.entrenamiento);
        let mut net = crear_red(cfg.ocultas, cfg.semilla).map_err(|e| e.to_string())?;
        let mse_history = net
            .train(&train_xs, &train_ys, cfg.epocas, cfg.alpha)
            .map_err(|e| e.to_string())?;
        let mse = *mse_history.last().unwrap_or(&0.0);
        let accuracy = exactitud_argmax(&net, &train_xs, &train_ys).map_err(|e| e.to_string())?;
        let current_pixels = prototipo(0).into_vec();

        let mut state = Self {
            net,
            dataset,
            train_xs,
            train_ys,
            alpha: cfg.alpha,
            hidden: cfg.ocultas,
            seed: cfg.semilla,
            epoch: cfg.epocas,
            mse,
            accuracy,
            mse_history,
            is_training: false,
            is_auto_demo: false,
            lesioned_hidden: Vec::new(),
            fault_tolerance_note: String::new(),
            inspected_hidden: None,
            weights_version: 1,
            seq: 0,
            step_phase: StepPhase::Prediction,
            current_pixels,
            current_target: Some(0),
            noise_bits: 0,
            last_loss: None,
            infer_us: 0,
            mission_step: 1,
            mission_hint: mission_hint_for(1).to_string(),
            last_event_banner: String::new(),
            equation_note: String::new(),
            source: CmdSource::Terminal,
            noise_counter: 1,
            active_job_id: 0,
        };
        state.run_forward_and_backward(Some(0))?;
        state.equation_note = state.format_prediction_note();
        state.fault_tolerance_note = state.format_fault_tolerance_note();
        let (label, pct) = state.winner_summary();
        state.last_event_banner = format!(
            "🦀 Red neuronal 25→10→5 lista ({PRETRAIN_EPOCHS} épocas) · Vocal A → {label} ({pct:.1}%) en {} µs",
            state.infer_us
        );
        Ok(state)
    }

    /// Cancela cualquier animación, auto-demo o entrenamiento en curso incrementando el ID de trabajo.
    pub fn bump_job(&mut self) -> u64 {
        self.active_job_id += 1;
        self.is_auto_demo = false;
        self.active_job_id
    }

    /// Aplica el comando `Preset` en la red real y devuelve `true` si debe auto-avanzar fases.
    pub fn apply_preset(
        &mut self,
        source: CmdSource,
        vocal: usize,
        noise_bits: usize,
        auto_step: bool,
        freeze_input: bool,
        cancel_active: bool,
    ) -> Result<(Snapshot, bool), String> {
        if vocal >= CLASES.len() {
            return Err(format!(
                "vocal inválida ({vocal}): debe estar entre 0 (A) y 4 (U)"
            ));
        }
        if noise_bits > PIXELES {
            return Err(format!(
                "noise_bits inválido ({noise_bits}): máximo permitido {PIXELES}"
            ));
        }

        if cancel_active {
            self.bump_job();
        }
        self.is_training = false;
        self.source = source;
        self.current_target = Some(vocal);
        self.noise_bits = noise_bits;

        let base = prototipo(vocal);
        let pixels_vec = if noise_bits == 0 {
            base
        } else {
            self.noise_counter = self.noise_counter.wrapping_add(1);
            let mut rng =
                Rng::new(self.seed ^ (self.noise_counter.wrapping_mul(0x9E37_79B9_7F4A_7C15)));
            con_ruido(&base, noise_bits, &mut rng)
        };
        self.current_pixels = pixels_vec.into_vec();

        if auto_step || freeze_input {
            self.set_input_phase();
            self.fault_tolerance_note = self.format_fault_tolerance_note();
            self.last_event_banner = format!(
                "{} Vocal '{}' cargada (ruido {noise_bits} bit/s) en fase Entrada",
                source_prefix(source),
                CLASES[vocal]
            );
            return Ok((self.build_snapshot(false), auto_step));
        }

        self.run_forward_and_backward(Some(vocal))?;
        self.step_phase = StepPhase::Prediction;
        self.equation_note = self.format_prediction_note();
        self.fault_tolerance_note = self.format_fault_tolerance_note();
        let (pred_label, pct) = self.winner_summary();
        self.last_event_banner = format!(
            "{} Vocal '{}' (ruido {noise_bits}) · Rust calculó en {} µs → {pred_label} ({pct:.1}%)",
            source_prefix(source),
            CLASES[vocal],
            self.infer_us
        );
        Ok((self.build_snapshot(false), false))
    }

    /// Aplica inferencia directa sobre una matriz de 25 píxeles dibujada por el usuario.
    pub fn apply_infer(&mut self, source: CmdSource, pixels: Vec<f64>) -> Result<Snapshot, String> {
        if pixels.len() != PIXELES {
            return Err(format!(
                "pixels debe tener exactamente {PIXELES} elementos, se recibieron {}",
                pixels.len()
            ));
        }
        if pixels.iter().any(|p| !p.is_finite()) {
            return Err("pixels contiene valores no finitos (NaN o infinito)".into());
        }

        self.bump_job();
        self.is_training = false;
        self.source = source;
        self.current_pixels = pixels.into_iter().map(|p| p.clamp(0.0, 1.0)).collect();
        self.current_target = None;
        self.noise_bits = 0;

        self.run_forward_and_backward(None)?;
        self.step_phase = StepPhase::Prediction;
        self.equation_note = self.format_prediction_note();
        self.fault_tolerance_note = self.format_fault_tolerance_note();
        let (pred_label, pct) = self.winner_summary();
        self.last_event_banner = format!(
            "{} Matriz 5×5 modificada · Rust recalculó en {} µs → {pred_label} ({pct:.1}%)",
            source_prefix(source),
            self.infer_us
        );
        Ok(self.build_snapshot(false))
    }

    /// Ejecuta una fase puntual del modo educativo paso a paso.
    pub fn apply_step_phase(
        &mut self,
        source: CmdSource,
        phase: StepPhase,
        cancel_active: bool,
    ) -> Result<Snapshot, String> {
        if cancel_active {
            self.bump_job();
        }
        self.source = source;

        match phase {
            StepPhase::Input => {
                self.set_input_phase();
                self.fault_tolerance_note = self.format_fault_tolerance_note();
                self.last_event_banner = format!(
                    "{} Paso educativo: Entrada a⁽⁰⁾ cargada (5×5)",
                    source_prefix(source)
                );
            }
            StepPhase::Forward => {
                let x = Vector::new(self.current_pixels.clone());
                let out = self.timed_forward(&x)?;
                self.last_loss = None;
                self.step_phase = StepPhase::Forward;
                let max_h = self
                    .collect_activations()
                    .get(1)
                    .and_then(|v| v.iter().copied().reduce(f64::max))
                    .unwrap_or(0.0);
                let pred = out.argmax().unwrap_or(0);
                let prob = out.as_slice().get(pred).copied().unwrap_or(0.0) * 100.0;
                self.equation_note = format!(
                    "Forward ({} µs): z⁽ˡ⁾ = W⁽ˡ⁾·a⁽ˡ⁻¹⁾ + b⁽ˡ⁾, a = σ(z) | Máx oculta: {max_h:.2} | Parcial: {} ({prob:.1}%)",
                    self.infer_us, CLASES[pred]
                );
                self.fault_tolerance_note = self.format_fault_tolerance_note();
                self.last_event_banner = format!(
                    "{} Propagación Forward en {} µs → parcial {} ({prob:.1}%)",
                    source_prefix(source),
                    self.infer_us,
                    CLASES[pred]
                );
            }
            StepPhase::LossBackprop => {
                let loss = self.run_forward_and_backward(self.current_target)?;
                self.step_phase = StepPhase::LossBackprop;
                let target_idx = self.effective_target();
                let suffix = if self.current_target.is_some() {
                    format!("objetivo {}", CLASES[target_idx])
                } else {
                    format!("objetivo predicho {}", CLASES[target_idx])
                };
                self.equation_note = format!(
                    "Backprop ({suffix}): MSE = {loss:.5} | δ⁽ˡ⁾ = (W⁽ˡ⁺¹⁾ᵀ·δ⁽ˡ⁺¹⁾) ⊙ σ'(z⁽ˡ⁾)"
                );
                self.fault_tolerance_note = self.format_fault_tolerance_note();
                self.last_event_banner = format!(
                    "{} Backpropagation ({suffix}) · MSE = {loss:.5}",
                    source_prefix(source)
                );
            }
            StepPhase::Prediction => {
                self.run_forward_and_backward(self.current_target)?;
                self.step_phase = StepPhase::Prediction;
                self.equation_note = self.format_prediction_note();
                self.fault_tolerance_note = self.format_fault_tolerance_note();
                let (pred_label, pct) = self.winner_summary();
                self.last_event_banner = format!(
                    "{} Predicción final en {} µs → {pred_label} ({pct:.1}%)",
                    source_prefix(source),
                    self.infer_us
                );
            }
        }
        Ok(self.build_snapshot(false))
    }

    /// Reinicia la red con pesos aleatorios reproducibles.
    pub fn apply_reset(
        &mut self,
        source: CmdSource,
        hidden: usize,
        seed: u64,
        cancel_active: bool,
    ) -> Result<Snapshot, String> {
        validate_hidden(hidden)?;
        if cancel_active {
            self.bump_job();
        }
        self.is_training = false;
        self.source = source;
        self.rebuild_network(hidden, seed)?;
        self.run_forward_and_backward(self.current_target)?;
        self.step_phase = StepPhase::Prediction;
        self.equation_note = format!(
            "Red reiniciada (25 → {hidden} → 5, semilla {seed}) con pesos aleatorios | MSE inicial: {:.4}",
            self.mse
        );
        self.fault_tolerance_note = self.format_fault_tolerance_note();
        self.last_event_banner = format!(
            "{} Memoria borrada (25→{hidden}→5) · Pesos aleatorios listos para entrenar",
            source_prefix(source)
        );
        Ok(self.build_snapshot(true))
    }

    /// Enciende o apaga una neurona oculta para demostrar tolerancia a fallos (ablación en vivo).
    pub fn apply_toggle_lesion(
        &mut self,
        source: CmdSource,
        layer: usize,
        index: usize,
    ) -> Result<Snapshot, String> {
        if layer != HIDDEN_LAYER_INDEX {
            return Err(format!(
                "layer inválido ({layer}): la cirugía neuronal solo soporta la capa oculta (layer: {HIDDEN_LAYER_INDEX})"
            ));
        }
        if index >= self.hidden {
            return Err(format!(
                "index inválido ({index}): debe estar entre 0 y {}",
                self.hidden - 1
            ));
        }

        self.bump_job();
        self.is_training = false;
        self.source = source;

        let turned_off = if let Some(pos) = self.lesioned_hidden.iter().position(|&i| i == index) {
            self.lesioned_hidden.remove(pos);
            false
        } else {
            self.lesioned_hidden.push(index);
            self.lesioned_hidden.sort_unstable();
            true
        };

        self.run_forward_and_backward(self.current_target)?;
        self.accuracy = self.evaluate_current_accuracy()?;
        self.step_phase = StepPhase::Prediction;
        self.equation_note = self.format_prediction_note();
        self.fault_tolerance_note = self.format_fault_tolerance_note();
        let (pred_label, pct) = self.winner_summary();
        let verb = if turned_off { "apagada" } else { "reactivada" };
        let icon = if turned_off { "⚡" } else { "🩺" };
        self.last_event_banner = format!(
            "{} {icon} Cirugía neuronal: h{index} {verb} ({}/{}) · → {pred_label} ({pct:.1}%) en {} µs",
            source_prefix(source),
            self.lesioned_hidden.len(),
            self.hidden,
            self.infer_us
        );
        Ok(self.build_snapshot(false))
    }

    /// Reactiva todas las neuronas ocultas silenciadas.
    pub fn apply_clear_lesions(&mut self, source: CmdSource) -> Result<Snapshot, String> {
        self.bump_job();
        self.is_training = false;
        self.source = source;
        self.lesioned_hidden.clear();

        self.run_forward_and_backward(self.current_target)?;
        self.accuracy = self.evaluate_current_accuracy()?;
        self.step_phase = StepPhase::Prediction;
        self.equation_note = self.format_prediction_note();
        self.fault_tolerance_note = self.format_fault_tolerance_note();
        let (pred_label, pct) = self.winner_summary();
        self.last_event_banner = format!(
            "{} 🩺 Red sanada (0/{} neuronas apagadas) · → {pred_label} ({pct:.1}%) en {} µs",
            source_prefix(source),
            self.hidden,
            self.infer_us
        );
        Ok(self.build_snapshot(false))
    }

    /// Selecciona o cierra la inspección de Rayos X de una neurona oculta.
    pub fn apply_inspect_neuron(
        &mut self,
        source: CmdSource,
        layer: usize,
        index: Option<usize>,
    ) -> Result<Snapshot, String> {
        if layer != HIDDEN_LAYER_INDEX {
            return Err(format!(
                "layer inválido ({layer}): los Rayos X inspeccionan la capa oculta (layer: {HIDDEN_LAYER_INDEX})"
            ));
        }
        if let Some(idx) = index
            && idx >= self.hidden
        {
            return Err(format!(
                "index inválido ({idx}): debe estar entre 0 y {}",
                self.hidden - 1
            ));
        }

        self.source = source;
        self.inspected_hidden = index;
        if let Some(idx) = index {
            let inspect = self.collect_hidden_inspect();
            if let Some(info) = inspect.get(idx) {
                self.last_event_banner = format!(
                    "{} 🔬 Rayos X en h{idx} · Especializada en '{}' (z={:.2}, a={:.2})",
                    source_prefix(source),
                    info.top_vowel,
                    info.z_val,
                    info.activation
                );
            }
        } else {
            self.last_event_banner = format!("{} 🔬 Panel de Rayos X cerrado", source_prefix(source));
        }
        Ok(self.build_snapshot(false))
    }

    /// Actualiza el paso actual de la misión guiada (`1..=4`).
    pub fn apply_mission_step(&mut self, source: CmdSource, step: u8) -> Result<Snapshot, String> {
        if !(1..=4).contains(&step) {
            return Err(format!(
                "step inválido ({step}): la misión guiada admite pasos de 1 a 4"
            ));
        }
        self.source = source;
        self.mission_step = step;
        self.mission_hint = mission_hint_for(step).to_string();
        self.last_event_banner = format!("🎯 Misión {}", self.mission_hint);
        Ok(self.build_snapshot(false))
    }

    /// Registra una acción física del jurado en los Meta Quest 3 para mostrarla en la TV.
    pub fn apply_vr_event(
        &mut self,
        source: CmdSource,
        action: String,
        detail: String,
    ) -> Result<Snapshot, String> {
        let act = action.trim();
        if act.is_empty() {
            return Err("vr_event.action no puede estar vacío".into());
        }
        self.source = source;
        let det = detail.trim();
        let (pred_label, pct) = self.winner_summary();

        self.last_event_banner = match act {
            "pixel_toggle" => {
                let what = if det.is_empty() {
                    "un píxel 5×5"
                } else {
                    det
                };
                format!(
                    "🥽 El jurado editó {what} · Rust recalculó en {} µs → {pred_label} ({pct:.1}%)",
                    self.infer_us
                )
            }
            "grab_network" => {
                if det.is_empty() {
                    "🥽 El jurado agarró y exploró el cerebro 3D en Quest 3".to_string()
                } else {
                    format!("🥽 El jurado exploró el cerebro 3D ({det})")
                }
            }
            "trigger_train" => format!(
                "🥽 El jurado activó entrenamiento en vivo desde VR · Época {} (MSE {:.4})",
                self.epoch, self.mse
            ),
            "add_noise" => {
                let what = if det.is_empty() {
                    format!("{} bits", self.noise_bits)
                } else {
                    det.to_string()
                };
                format!(
                    "🥽 El jurado inyectó ruido ({what}) · Rust predice {pred_label} ({pct:.1}%) en {} µs",
                    self.infer_us
                )
            }
            "toggle_passthrough" => {
                if det.is_empty() {
                    "🥽 El jurado alternó Passthrough / Escena 3D en Quest 3".to_string()
                } else {
                    format!("🥽 Modo visual Quest 3: {det}")
                }
            }
            other => {
                if det.is_empty() {
                    format!("🥽 Acción VR ({other}) · Predicción actual: {pred_label} ({pct:.1}%)")
                } else {
                    format!("🥽 Acción VR ({other}: {det}) · {pred_label} ({pct:.1}%)")
                }
            }
        };
        Ok(self.build_snapshot(false))
    }

    /// Prepara la red y el dataset para una corrida de entrenamiento en vivo.
    pub fn prepare_training(
        &mut self,
        source: CmdSource,
        alpha: f64,
        epochs: usize,
        hidden: usize,
        seed: u64,
        reset_first: bool,
        cancel_active: bool,
    ) -> Result<u64, String> {
        if !alpha.is_finite() || alpha <= 0.0 || alpha > 10.0 {
            return Err(format!("alpha inválido ({alpha}): use un valor en (0, 10]"));
        }
        if epochs == 0 || epochs > 5000 {
            return Err(format!("epochs inválido ({epochs}): debe estar en 1..=5000"));
        }
        validate_hidden(hidden)?;

        let job_id = if cancel_active {
            self.bump_job()
        } else {
            self.active_job_id
        };
        self.source = source;
        self.alpha = alpha;
        if reset_first || hidden != self.hidden || seed != self.seed {
            self.rebuild_network(hidden, seed)?;
        }
        self.lesioned_hidden.clear();
        self.run_forward_and_backward(self.current_target)?;
        self.accuracy = self.evaluate_current_accuracy()?;
        self.is_training = true;
        self.step_phase = StepPhase::LossBackprop;
        self.equation_note = format!(
            "Entrenando en Rust: α = {alpha:.3}, {epochs} épocas | Paso SGD: θ ← θ − α·∇θ L"
        );
        self.fault_tolerance_note = self.format_fault_tolerance_note();
        self.last_event_banner = format!(
            "{} Entrenamiento en vivo iniciado (α={alpha:.2}, {epochs} épocas)...",
            source_prefix(source)
        );
        Ok(job_id)
    }

    /// Prepara uno de los experimentos educativos predefinidos (`slow`, `optimal`, `chaotic`).
    pub fn prepare_learning_experiment(
        &mut self,
        source: CmdSource,
        preset: LearningPreset,
        epochs_override: Option<usize>,
        delay_override: Option<u64>,
        cancel_active: bool,
    ) -> Result<(u64, usize, u64), String> {
        let (alpha, def_epochs, def_delay, _, summary) = preset.config();
        let epochs = epochs_override.unwrap_or(def_epochs);
        let delay_ms = delay_override.unwrap_or(def_delay);
        let job_id = self.prepare_training(
            source,
            alpha,
            epochs,
            DEFAULT_HIDDEN,
            SEMILLA_POR_DEFECTO,
            true,
            cancel_active,
        )?;
        self.equation_note = format!(
            "Experimento {summary} · {epochs} épocas | θ ← θ − α·∇θ L"
        );
        self.last_event_banner = format!(
            "{} 🧪 Experimento iniciado: {summary} ({epochs} épocas)",
            source_prefix(source)
        );
        Ok((job_id, epochs, delay_ms))
    }

    /// Ejecuta un lote de épocas reales y refresca activaciones/deltas para el snapshot.
    pub fn run_training_batch(&mut self, batch_epochs: usize) -> Result<(), String> {
        for _ in 0..batch_epochs {
            for (x, y) in self.train_xs.iter().zip(&self.train_ys) {
                self.net
                    .train_step(x, y, self.alpha)
                    .map_err(|e| e.to_string())?;
            }
            self.epoch += 1;
            let mse = self
                .net
                .evaluate_mse(&self.train_xs, &self.train_ys)
                .map_err(|e| e.to_string())?;
            self.mse = mse;
            self.mse_history.push(mse);
        }
        self.accuracy =
            exactitud_argmax(&self.net, &self.train_xs, &self.train_ys).map_err(|e| e.to_string())?;
        self.weights_version += 1;
        self.run_forward_and_backward(self.current_target)?;
        self.step_phase = StepPhase::LossBackprop;
        self.equation_note = format!(
            "Época {} | α = {:.3} | MSE = {:.5} | Exactitud train: {:.1}% | θ ← θ − α·∇θ L",
            self.epoch,
            self.alpha,
            self.mse,
            self.accuracy * 100.0
        );
        self.last_event_banner = format!(
            "⚡ Entrenando en Rust: Época {} · MSE {:.5} · Exactitud {:.1}%",
            self.epoch,
            self.mse,
            self.accuracy * 100.0
        );
        Ok(())
    }

    /// Construye el payload completo de pesos de todas las capas.
    pub fn weights_payload(&self) -> WeightsPayload {
        let layers = self
            .net
            .layers()
            .iter()
            .map(|layer| {
                let w = layer.weights();
                let mut rows = Vec::with_capacity(w.rows());
                for r in 0..w.rows() {
                    let start = r * w.cols();
                    let end = start + w.cols();
                    rows.push(w.as_slice()[start..end].to_vec());
                }
                LayerWeights {
                    rows: w.rows(),
                    cols: w.cols(),
                    weights: rows,
                    biases: layer.biases().as_slice().to_vec(),
                }
            })
            .collect();
        WeightsPayload {
            version: self.weights_version,
            layers,
        }
    }

    /// Construye un `Snapshot` consistente con el estado actual.
    pub fn build_snapshot(&mut self, include_weights: bool) -> Snapshot {
        self.seq += 1;
        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);

        let (activations, deltas, top_connections, prediction) = match self.step_phase {
            StepPhase::Input => (
                vec![
                    self.current_pixels.clone(),
                    vec![0.0; self.hidden],
                    vec![0.0; CLASES.len()],
                ],
                vec![vec![0.0; self.hidden], vec![0.0; CLASES.len()]],
                Vec::new(),
                PredictionInfo {
                    class_index: None,
                    label: None,
                    probabilities: vec![0.0; CLASES.len()],
                    confidence: 0.0,
                    margin: 0.0,
                    target_index: self.current_target,
                    target_label: self.current_target.map(|i| CLASES[i].to_string()),
                    loss: None,
                },
            ),
            StepPhase::Forward => {
                let acts = self.collect_activations();
                let conns = self.collect_top_connections(&acts);
                let pred = self.collect_prediction(acts.last().map(Vec::as_slice).unwrap_or(&[]), None);
                (
                    acts,
                    vec![vec![0.0; self.hidden], vec![0.0; CLASES.len()]],
                    conns,
                    pred,
                )
            }
            StepPhase::LossBackprop | StepPhase::Prediction => {
                let acts = self.collect_activations();
                let mut deltas: Vec<Vec<f64>> = self
                    .net
                    .layers()
                    .iter()
                    .map(|l| l.delta().as_slice().to_vec())
                    .collect();
                if let Some(hidden_deltas) = deltas.first_mut() {
                    for &lesioned in &self.lesioned_hidden {
                        if lesioned < hidden_deltas.len() {
                            hidden_deltas[lesioned] = 0.0;
                        }
                    }
                }
                let conns = self.collect_top_connections(&acts);
                let pred = self.collect_prediction(
                    acts.last().map(Vec::as_slice).unwrap_or(&[]),
                    self.last_loss,
                );
                (acts, deltas, conns, pred)
            }
        };

        let hidden_inspect = self.collect_hidden_inspect();

        Snapshot {
            msg_type: "snapshot".to_string(),
            seq: self.seq,
            timestamp_ms,
            source: self.source,
            step_phase: self.step_phase,
            equation_note: self.equation_note.clone(),
            infer_us: self.infer_us,
            mission_step: self.mission_step,
            mission_hint: self.mission_hint.clone(),
            last_event_banner: self.last_event_banner.clone(),
            is_auto_demo: self.is_auto_demo,
            lesioned_hidden: self.lesioned_hidden.clone(),
            fault_tolerance_note: self.fault_tolerance_note.clone(),
            inspected_hidden: self.inspected_hidden,
            hidden_inspect,
            topology: self.net.topology(),
            labels: CLASES.iter().map(|c| c.to_string()).collect(),
            alpha: self.alpha,
            hidden: self.hidden,
            seed: self.seed,
            epoch: self.epoch,
            mse: self.mse,
            accuracy: self.accuracy,
            is_training: self.is_training,
            weights_version: self.weights_version,
            pixels: self.current_pixels.clone(),
            noise_bits: self.noise_bits,
            activations,
            deltas,
            top_connections,
            mse_history: self.mse_history.clone(),
            prediction,
            weights: if include_weights {
                Some(self.weights_payload())
            } else {
                None
            },
        }
    }

    fn rebuild_network(&mut self, hidden: usize, seed: u64) -> Result<(), String> {
        let cfg = Configuracion {
            epocas: 0,
            alpha: self.alpha,
            ocultas: hidden,
            semilla: seed,
            ..Configuracion::default()
        };
        if seed != self.seed {
            self.dataset = construir_dataset(&cfg);
            let (xs, ys) = a_vectores(&self.dataset.entrenamiento);
            self.train_xs = xs;
            self.train_ys = ys;
        }
        self.net = crear_red(hidden, seed).map_err(|e| e.to_string())?;
        self.hidden = hidden;
        self.seed = seed;
        self.lesioned_hidden.clear();
        if self.inspected_hidden.is_some_and(|idx| idx >= hidden) {
            self.inspected_hidden = None;
        }
        self.epoch = 0;
        self.mse_history.clear();
        self.mse = self
            .net
            .evaluate_mse(&self.train_xs, &self.train_ys)
            .map_err(|e| e.to_string())?;
        self.accuracy =
            exactitud_argmax(&self.net, &self.train_xs, &self.train_ys).map_err(|e| e.to_string())?;
        self.weights_version += 1;
        Ok(())
    }

    fn set_input_phase(&mut self) {
        self.step_phase = StepPhase::Input;
        self.last_loss = None;
        let label = self
            .current_target
            .map(|i| format!("vocal '{}'", CLASES[i]))
            .unwrap_or_else(|| "patrón manual".into());
        self.equation_note = format!(
            "Entrada: {label} (5×5, {} bit(s) de ruido) cargado en a⁽⁰⁾ ∈ {{0,1}}²⁵",
            self.noise_bits
        );
    }

    fn timed_forward(&mut self, x: &Vector) -> Result<Vector, String> {
        let t0 = Instant::now();
        let out = if self.lesioned_hidden.is_empty() {
            self.net.forward(x).map_err(|e| e.to_string())?
        } else {
            let layers = self.net.layers_mut();
            if layers.len() < 2 {
                return Err("topología inválida: se requieren al menos 2 capas".into());
            }
            let mut a1 = layers[0].forward(x).map_err(|e| e.to_string())?;
            for &idx in &self.lesioned_hidden {
                if idx < a1.len() {
                    a1.as_mut_slice()[idx] = 0.0;
                }
            }
            let mut current = a1;
            for layer in &mut layers[1..] {
                current = layer.forward(&current).map_err(|e| e.to_string())?;
            }
            current
        };
        self.infer_us = t0.elapsed().as_micros() as u64;
        Ok(out)
    }

    fn predict_with_lesions(&self, x: &Vector) -> Result<Vector, String> {
        if self.lesioned_hidden.is_empty() {
            return self.net.predict(x).map_err(|e| e.to_string());
        }
        let layers = self.net.layers();
        if layers.len() < 2 {
            return Err("topología inválida: se requieren al menos 2 capas".into());
        }
        let mut a1 = layers[0].compute(x).map_err(|e| e.to_string())?;
        for &idx in &self.lesioned_hidden {
            if idx < a1.len() {
                a1.as_mut_slice()[idx] = 0.0;
            }
        }
        let mut current = a1;
        for layer in &layers[1..] {
            current = layer.compute(&current).map_err(|e| e.to_string())?;
        }
        Ok(current)
    }

    fn evaluate_current_accuracy(&self) -> Result<f64, String> {
        if self.lesioned_hidden.is_empty() {
            return exactitud_argmax(&self.net, &self.train_xs, &self.train_ys)
                .map_err(|e| e.to_string());
        }
        if self.train_xs.is_empty() {
            return Ok(0.0);
        }
        let mut hits = 0usize;
        for (x, y) in self.train_xs.iter().zip(&self.train_ys) {
            let pred = self.predict_with_lesions(x)?;
            if pred.argmax() == y.argmax() {
                hits += 1;
            }
        }
        Ok(hits as f64 / self.train_xs.len() as f64)
    }

    fn run_forward_and_backward(&mut self, target_opt: Option<usize>) -> Result<f64, String> {
        let x = Vector::new(self.current_pixels.clone());
        let out = self.timed_forward(&x)?;
        let target_idx = target_opt.unwrap_or_else(|| out.argmax().unwrap_or(0));
        let mut target_vec = vec![0.0; CLASES.len()];
        target_vec[target_idx] = 1.0;
        let loss = self
            .net
            .backward(&Vector::new(target_vec))
            .map_err(|e| e.to_string())?;
        self.last_loss = Some(loss);
        Ok(loss)
    }

    fn effective_target(&self) -> usize {
        self.current_target.unwrap_or_else(|| {
            self.net
                .layers()
                .last()
                .and_then(|l| l.output().argmax())
                .unwrap_or(0)
        })
    }

    fn winner_summary(&self) -> (String, f64) {
        let out = self
            .net
            .layers()
            .last()
            .map(|l| l.output().as_slice())
            .unwrap_or(&[]);
        if out.is_empty() {
            return ("?".into(), 0.0);
        }
        let (idx, top1, _) = top1_top2(out);
        (CLASES[idx].to_string(), top1 * 100.0)
    }

    fn collect_activations(&self) -> Vec<Vec<f64>> {
        let mut acts = Vec::with_capacity(self.net.layers().len() + 1);
        acts.push(self.current_pixels.clone());
        for (idx, layer) in self.net.layers().iter().enumerate() {
            let mut out = layer.output().as_slice().to_vec();
            if idx == 0 {
                for &lesioned in &self.lesioned_hidden {
                    if lesioned < out.len() {
                        out[lesioned] = 0.0;
                    }
                }
            }
            acts.push(out);
        }
        acts
    }

    /// Recopila campos receptivos normalizados, `z_val`, activación y vocal dominante por neurona oculta.
    pub fn collect_hidden_inspect(&self) -> Vec<HiddenNeuronInspect> {
        let layers = self.net.layers();
        if layers.len() < 2 {
            return Vec::new();
        }
        let hidden_layer = &layers[0];
        let out_layer = &layers[1];
        let w1 = hidden_layer.weights();
        let b1 = hidden_layer.biases().as_slice();
        let z1 = hidden_layer.z().as_slice();
        let a1 = hidden_layer.output().as_slice();
        let w2 = out_layer.weights();
        let is_input_phase = self.step_phase == StepPhase::Input;

        (0..self.hidden)
            .map(|j| {
                let lesioned = self.lesioned_hidden.contains(&j);
                let raw_row: Vec<f64> = w1
                    .row(j)
                    .map(|v| v.into_vec())
                    .unwrap_or_else(|_| vec![0.0; PIXELES]);
                let max_abs = raw_row.iter().map(|w| w.abs()).fold(0.0_f64, f64::max);
                let receptive_field = if max_abs > 1e-12 {
                    raw_row
                        .iter()
                        .map(|&w| (w / max_abs).clamp(-1.0, 1.0))
                        .collect()
                } else {
                    vec![0.0; raw_row.len()]
                };

                let bias = b1.get(j).copied().unwrap_or(0.0);
                let z_val = if is_input_phase {
                    0.0
                } else {
                    z1.get(j).copied().unwrap_or(0.0)
                };
                let activation = if is_input_phase || lesioned {
                    0.0
                } else {
                    a1.get(j).copied().unwrap_or(0.0)
                };

                let mut output_weights = Vec::with_capacity(CLASES.len());
                let mut top_vowel_index = 0usize;
                let mut top_vowel_weight = f64::NEG_INFINITY;
                for c in 0..CLASES.len() {
                    let w = w2.get(c, j).unwrap_or(0.0);
                    output_weights.push(w);
                    if w > top_vowel_weight {
                        top_vowel_weight = w;
                        top_vowel_index = c;
                    }
                }
                if !top_vowel_weight.is_finite() {
                    top_vowel_weight = 0.0;
                }

                HiddenNeuronInspect {
                    index: j,
                    lesioned,
                    receptive_field,
                    bias,
                    z_val,
                    activation,
                    top_vowel: CLASES[top_vowel_index].to_string(),
                    top_vowel_index,
                    top_vowel_weight,
                    output_weights,
                }
            })
            .collect()
    }

    fn collect_top_connections(&self, acts: &[Vec<f64>]) -> Vec<ConnectionInfo> {
        let mut conns = Vec::new();
        for (layer_idx, layer) in self.net.layers().iter().enumerate() {
            let input_acts = match acts.get(layer_idx) {
                Some(v) => v,
                None => continue,
            };
            let w = layer.weights();
            for to_idx in 0..w.rows() {
                for (from_idx, &a_j) in input_acts.iter().enumerate() {
                    let weight = w.get(to_idx, from_idx).unwrap_or(0.0);
                    let contribution = weight * a_j;
                    conns.push(ConnectionInfo {
                        from_layer: layer_idx,
                        from_idx,
                        to_layer: layer_idx + 1,
                        to_idx,
                        weight,
                        signal: contribution,
                        contribution,
                    });
                }
            }
        }
        conns.sort_by(|a, b| {
            b.contribution
                .abs()
                .partial_cmp(&a.contribution.abs())
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        conns.truncate(TOP_CONNECTIONS_LIMIT);
        conns
    }

    fn collect_prediction(&self, probs: &[f64], loss: Option<f64>) -> PredictionInfo {
        let (class_index, confidence, margin) = top1_top2(probs);
        PredictionInfo {
            class_index: Some(class_index),
            label: Some(CLASES[class_index].to_string()),
            probabilities: probs.to_vec(),
            confidence,
            margin,
            target_index: self.current_target,
            target_label: self.current_target.map(|i| CLASES[i].to_string()),
            loss,
        }
    }

    fn format_prediction_note(&self) -> String {
        let out = self
            .net
            .layers()
            .last()
            .map(|l| l.output().as_slice())
            .unwrap_or(&[]);
        if out.is_empty() {
            return "Sin salida calculada".into();
        }
        let (idx, top1, margin) = top1_top2(out);
        format!(
            "Predicción: argmax(a⁽²⁾) = {} ({:.1}% | margen +{:.1}%) | Forward {} µs: z = W·x + b → Sigmoid",
            CLASES[idx],
            top1 * 100.0,
            margin * 100.0,
            self.infer_us
        )
    }

    /// Genera una nota corta sobre tolerancia a fallos para el cintillo de la TV.
    pub fn format_fault_tolerance_note(&self) -> String {
        let k = self.lesioned_hidden.len();
        let h = self.hidden;
        if k == 0 {
            return format!("🧠 Red intacta (0/{h} neuronas apagadas) · Capacidad completa");
        }
        if self.step_phase == StepPhase::Input {
            return format!(
                "⚡ Cirugía neuronal: {k}/{h} neuronas apagadas · Esperando propagación Forward"
            );
        }
        let out = self
            .net
            .layers()
            .last()
            .map(|l| l.output().as_slice())
            .unwrap_or(&[]);
        if out.is_empty() {
            return format!("⚡ Cirugía neuronal: {k}/{h} neuronas apagadas");
        }
        let (pred_idx, top1, _) = top1_top2(out);
        let label = CLASES[pred_idx];
        let pct = top1 * 100.0;
        let target_missed = self.current_target.is_some_and(|t| t != pred_idx);
        if target_missed || top1 < 0.55 || self.accuracy < 0.80 {
            format!(
                "⚠️ Daño crítico ({k}/{h}): la red perdió precisión (acc {:.0}% · {label}: {pct:.1}%)",
                self.accuracy * 100.0
            )
        } else {
            format!(
                "⚡ Cirugía neuronal: {k}/{h} neuronas apagadas · La red aún resiste ({label}: {pct:.1}%)"
            )
        }
    }
}

fn mission_hint_for(step: u8) -> &'static str {
    match step {
        1 => "1/4 · Toca los cubos 5×5 o elige una vocal y deforma píxeles.",
        2 => "2/4 · Agarra la red 3D con el grip para acercarla y ver sus pesos.",
        3 => "3/4 · Borra la memoria (Reset) y entrena la red en vivo desde cero.",
        4 => "4/4 · Desafío final: inyecta ruido extremo (+3/+5 bits) y prueba la red.",
        _ => "Explora la red neuronal 25→10→5 en tiempo real.",
    }
}

fn source_prefix(source: CmdSource) -> &'static str {
    match source {
        CmdSource::Terminal => "🖥️ Terminal:",
        CmdSource::Monitor => "🎛️ Monitor:",
        CmdSource::Vr => "🥽 Quest 3:",
    }
}

fn validate_hidden(hidden: usize) -> Result<(), String> {
    if !(2..=32).contains(&hidden) {
        return Err(format!(
            "hidden inválido ({hidden}): debe estar entre 2 y 32 neuronas"
        ));
    }
    Ok(())
}

fn top1_top2(probs: &[f64]) -> (usize, f64, f64) {
    let mut best_idx = 0usize;
    let mut best_val = f64::NEG_INFINITY;
    let mut second_val = f64::NEG_INFINITY;
    for (i, &p) in probs.iter().enumerate() {
        if p > best_val {
            second_val = best_val;
            best_val = p;
            best_idx = i;
        } else if p > second_val {
            second_val = p;
        }
    }
    let best = if best_val.is_finite() { best_val } else { 0.0 };
    let second = if second_val.is_finite() {
        second_val
    } else {
        0.0
    };
    (best_idx, best, (best - second).max(0.0))
}
