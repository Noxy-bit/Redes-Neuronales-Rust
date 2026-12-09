//! Servidor HTTP/HTTPS + WebSocket para la demo educativa VR + Monitor.

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Json, Response};
use axum::routing::{get, post};
use axum::Router;
use demo_vr_server::{Cmd, CmdSource, EngineState, Snapshot, StepPhase};
use serde::Serialize;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;
use tokio::sync::{Mutex, broadcast};
use tower_http::cors::CorsLayer;
use tower_http::services::ServeDir;

#[derive(Clone)]
struct AppState {
    engine: Arc<Mutex<EngineState>>,
    tx: broadcast::Sender<String>,
    ws_clients: Arc<AtomicUsize>,
    ca_cert_path: PathBuf,
}

#[derive(Serialize)]
struct CmdOkResponse {
    ok: bool,
    snapshot: Snapshot,
}

#[derive(Serialize)]
struct CmdErrResponse {
    ok: bool,
    error: String,
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    clients: usize,
}

struct ClientGuard(Arc<AtomicUsize>);

impl Drop for ClientGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::Relaxed);
    }
}

#[tokio::main]
async fn main() {
    let web_dir = resolve_demo_subpath("web");
    let certs_dir = resolve_demo_subpath("certs");
    if !web_dir.exists() {
        let _ = std::fs::create_dir_all(&web_dir);
    }

    let engine = EngineState::new().expect("no se pudo inicializar la red neuronal de vocales");
    let (tx, _) = broadcast::channel::<String>(256);
    let state = AppState {
        engine: Arc::new(Mutex::new(engine)),
        tx,
        ws_clients: Arc::new(AtomicUsize::new(0)),
        ca_cert_path: certs_dir.join("ca.crt"),
    };

    let app = Router::new()
        .route("/ws", get(ws_handler))
        .route("/api/cmd", post(api_cmd_handler))
        .route("/api/state", get(api_state_handler))
        .route("/api/weights", get(api_weights_handler))
        .route("/api/health", get(api_health_handler))
        .route("/ca.crt", get(ca_cert_handler))
        .fallback_service(ServeDir::new(&web_dir))
        .layer(CorsLayer::permissive())
        .with_state(state);

    let http_port: u16 = std::env::var("DEMO_VR_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8080);
    let https_port: u16 = std::env::var("DEMO_VR_TLS_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8443);

    let cert_path = certs_dir.join("cert.pem");
    let key_path = certs_dir.join("key.pem");
    if cert_path.exists() && key_path.exists() {
        let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
        let tls_app = app.clone();
        let tls_addr = SocketAddr::from(([0, 0, 0, 0], https_port));
        match axum_server::tls_rustls::RustlsConfig::from_pem_file(&cert_path, &key_path).await {
            Ok(tls_cfg) => {
                println!(
                    "TLS activo: https://0.0.0.0:{https_port} (cert: {})",
                    cert_path.display()
                );
                tokio::spawn(async move {
                    if let Err(e) = axum_server::bind_rustls(tls_addr, tls_cfg)
                        .serve(tls_app.into_make_service())
                        .await
                    {
                        eprintln!("Error en servidor HTTPS :{https_port}: {e}");
                    }
                });
            }
            Err(e) => {
                eprintln!(
                    "Aviso: no se pudo cargar TLS ({}): {e}. Continuando solo en HTTP :{http_port}.",
                    cert_path.display()
                );
            }
        }
    }

    let http_addr = SocketAddr::from(([0, 0, 0, 0], http_port));
    println!("=== Servidor Demo VR (Rust puro) ===");
    println!("Estáticos : {}", web_dir.display());
    println!("Monitor   : http://localhost:{http_port}/monitor.html");
    println!("Quest 3   : http://localhost:{http_port}/vr.html");
    println!("WebSocket : ws://localhost:{http_port}/ws");
    println!("API HTTP  : http://localhost:{http_port}/api/cmd");

    let listener = tokio::net::TcpListener::bind(http_addr)
        .await
        .unwrap_or_else(|e| panic!("no se pudo abrir el puerto {http_port}: {e}"));
    axum::serve(listener, app)
        .await
        .expect("falló el servidor HTTP");
}

fn resolve_demo_subpath(sub: &str) -> PathBuf {
    let candidates = [
        Path::new("demo-vr").join(sub),
        Path::new("..").join(sub),
        Path::new(sub).to_path_buf(),
        Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join(sub),
    ];
    for c in &candidates {
        if c.exists() {
            return c.canonicalize().unwrap_or_else(|_| c.clone());
        }
    }
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join(sub)
}

async fn api_health_handler(State(state): State<AppState>) -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        clients: state.ws_clients.load(Ordering::Relaxed),
    })
}

async fn api_state_handler(State(state): State<AppState>) -> Json<Snapshot> {
    let mut eng = state.engine.lock().await;
    Json(eng.build_snapshot(true))
}

async fn api_weights_handler(State(state): State<AppState>) -> Json<demo_vr_server::WeightsPayload> {
    let eng = state.engine.lock().await;
    Json(eng.weights_payload())
}

async fn ca_cert_handler(State(state): State<AppState>) -> Response {
    match tokio::fs::read(&state.ca_cert_path).await {
        Ok(bytes) => {
            let mut resp = Response::new(axum::body::Body::from(bytes));
            resp.headers_mut().insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/x-x509-ca-cert"),
            );
            resp
        }
        Err(_) => (StatusCode::NOT_FOUND, "ca.crt no generado en demo-vr/certs/").into_response(),
    }
}

async fn api_cmd_handler(State(state): State<AppState>, Json(cmd): Json<Cmd>) -> Response {
    match execute_cmd(&state, cmd, CmdSource::Terminal).await {
        Ok(snapshot) => (
            StatusCode::OK,
            Json(CmdOkResponse {
                ok: true,
                snapshot,
            }),
        )
            .into_response(),
        Err(error) => (
            StatusCode::BAD_REQUEST,
            Json(CmdErrResponse { ok: false, error }),
        )
            .into_response(),
    }
}

async fn ws_handler(ws: WebSocketUpgrade, State(state): State<AppState>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws_socket(socket, state))
}

async fn handle_ws_socket(mut socket: WebSocket, state: AppState) {
    state.ws_clients.fetch_add(1, Ordering::Relaxed);
    let _guard = ClientGuard(state.ws_clients.clone());

    let initial_json = {
        let mut eng = state.engine.lock().await;
        let snap = eng.build_snapshot(true);
        serde_json::to_string(&snap).ok()
    };
    if let Some(txt) = initial_json
        && socket.send(Message::Text(txt.into())).await.is_err()
    {
        return;
    }

    let mut rx = state.tx.subscribe();
    loop {
        tokio::select! {
            msg = rx.recv() => {
                match msg {
                    Ok(payload) => {
                        if socket.send(Message::Text(payload.into())).await.is_err() {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(broadcast::error::RecvError::Closed) => break,
                }
            }
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        match serde_json::from_str::<Cmd>(&text) {
                            Ok(cmd) => {
                                if let Err(err) = execute_cmd(&state, cmd, CmdSource::Monitor).await {
                                    let err_json = serde_json::json!({
                                        "type": "error",
                                        "error": err
                                    }).to_string();
                                    let _ = socket.send(Message::Text(err_json.into())).await;
                                }
                            }
                            Err(err) => {
                                let err_json = serde_json::json!({
                                    "type": "error",
                                    "error": format!("JSON inválido: {err}")
                                }).to_string();
                                let _ = socket.send(Message::Text(err_json.into())).await;
                            }
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(_)) => {}
                    Some(Err(_)) => break,
                }
            }
        }
    }
}

fn broadcast_snapshot(state: &AppState, snap: &Snapshot) {
    if let Ok(json) = serde_json::to_string(snap) {
        let _ = state.tx.send(json);
    }
}

async fn execute_cmd(
    state: &AppState,
    cmd: Cmd,
    default_source: CmdSource,
) -> Result<Snapshot, String> {
    let source = cmd.resolved_source(default_source);
    match cmd {
        Cmd::Preset {
            vocal,
            noise_bits,
            auto_step,
            freeze_input,
            ..
        } => {
            let (snap, job_id) = {
                let mut eng = state.engine.lock().await;
                let (snap, should_auto) =
                    eng.apply_preset(source, vocal, noise_bits, auto_step, freeze_input, true)?;
                let job_id = if should_auto {
                    Some(eng.active_job_id)
                } else {
                    None
                };
                (snap, job_id)
            };
            broadcast_snapshot(state, &snap);
            if let Some(job) = job_id {
                spawn_auto_step(state.clone(), source, job);
            }
            Ok(snap)
        }
        Cmd::Infer { pixels, .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_infer(source, pixels)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::StepPhase { phase, .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_step_phase(source, phase, true)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::Reset { hidden, seed, .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_reset(source, hidden, seed, true)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::MissionStep { step, .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_mission_step(source, step)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::VrEvent { action, detail, .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_vr_event(source, action, detail)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::DemoScript { .. } => {
            let (snap, job_id) = {
                let mut eng = state.engine.lock().await;
                let job_id = eng.bump_job();
                eng.is_auto_demo = true;
                let (mut snap, _) = eng.apply_preset(source, 0, 0, false, false, false)?;
                snap.last_event_banner =
                    "🤖 Auto-demo iniciada: A limpia → ruido → reset → entrenamiento en vivo"
                        .to_string();
                eng.last_event_banner = snap.last_event_banner.clone();
                (snap, job_id)
            };
            broadcast_snapshot(state, &snap);
            spawn_demo_script(state.clone(), source, job_id);
            Ok(snap)
        }
        Cmd::TrainStart {
            alpha,
            epochs,
            hidden,
            seed,
            delay_ms,
            reset_first,
            ..
        } => {
            let (snap, job_id) = {
                let mut eng = state.engine.lock().await;
                let job_id =
                    eng.prepare_training(source, alpha, epochs, hidden, seed, reset_first, true)?;
                let snap = eng.build_snapshot(true);
                (snap, job_id)
            };
            broadcast_snapshot(state, &snap);
            spawn_training_loop(state.clone(), epochs, delay_ms, job_id);
            Ok(snap)
        }
        Cmd::ToggleLesion { layer, index, .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_toggle_lesion(source, layer, index)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::ClearLesions { .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_clear_lesions(source)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::InspectNeuron { layer, index, .. } => {
            let snap = {
                let mut eng = state.engine.lock().await;
                eng.apply_inspect_neuron(source, layer, index)?
            };
            broadcast_snapshot(state, &snap);
            Ok(snap)
        }
        Cmd::LearningExperiment {
            preset,
            epochs,
            delay_ms,
            ..
        } => {
            let (snap, job_id, eff_epochs, eff_delay) = {
                let mut eng = state.engine.lock().await;
                let (job_id, eff_epochs, eff_delay) =
                    eng.prepare_learning_experiment(source, preset, epochs, delay_ms, true)?;
                let snap = eng.build_snapshot(true);
                (snap, job_id, eff_epochs, eff_delay)
            };
            broadcast_snapshot(state, &snap);
            spawn_training_loop(state.clone(), eff_epochs, eff_delay, job_id);
            Ok(snap)
        }
    }
}

fn spawn_auto_step(state: AppState, source: CmdSource, job_id: u64) {
    tokio::spawn(async move {
        let phases = [
            StepPhase::Forward,
            StepPhase::LossBackprop,
            StepPhase::Prediction,
        ];
        for phase in phases {
            tokio::time::sleep(Duration::from_millis(450)).await;
            let snap_opt = {
                let mut eng = state.engine.lock().await;
                if eng.active_job_id != job_id {
                    None
                } else {
                    eng.apply_step_phase(source, phase, false).ok()
                }
            };
            match snap_opt {
                Some(snap) => broadcast_snapshot(&state, &snap),
                None => break,
            }
        }
    });
}

fn spawn_training_loop(state: AppState, total_epochs: usize, delay_ms: u64, job_id: u64) {
    tokio::spawn(async move {
        let batch_size = if delay_ms == 0 {
            total_epochs
        } else {
            (total_epochs / 60).max(1)
        };
        let mut remaining = total_epochs;

        while remaining > 0 {
            let step = remaining.min(batch_size);
            remaining -= step;
            let is_last = remaining == 0;

            let snap_opt = {
                let mut eng = state.engine.lock().await;
                if eng.active_job_id != job_id {
                    None
                } else if let Err(e) = eng.run_training_batch(step) {
                    eng.is_training = false;
                    eng.equation_note = format!("Error durante entrenamiento: {e}");
                    Some(eng.build_snapshot(true))
                } else {
                    if is_last {
                        eng.is_training = false;
                        eng.is_auto_demo = false;
                        eng.step_phase = StepPhase::Prediction;
                        eng.fault_tolerance_note = eng.format_fault_tolerance_note();
                        eng.equation_note = format!(
                            "Entrenamiento completo ({} épocas) | α = {:.3} | MSE = {:.5} | Exactitud = {:.1}%",
                            eng.epoch,
                            eng.alpha,
                            eng.mse,
                            eng.accuracy * 100.0
                        );
                        eng.last_event_banner = format!(
                            "🎉 Entrenamiento completo ({} épocas) · MSE {:.5} · Exactitud {:.1}%",
                            eng.epoch,
                            eng.mse,
                            eng.accuracy * 100.0
                        );
                    }
                    Some(eng.build_snapshot(true))
                }
            };

            match snap_opt {
                Some(snap) => broadcast_snapshot(&state, &snap),
                None => break,
            }

            if !is_last && delay_ms > 0 {
                tokio::time::sleep(Duration::from_millis(delay_ms)).await;
            }
        }
    });
}

fn spawn_demo_script(state: AppState, source: CmdSource, job_id: u64) {
    tokio::spawn(async move {
        let steps: &[(u64, usize, usize, &str)] = &[
            (1500, 0, 2, "🤖 Auto-demo: Vocal A con 2 bits de ruido"),
            (1500, 1, 2, "🤖 Auto-demo: Vocal E con 2 bits de ruido"),
        ];

        for &(wait_ms, vocal, noise, prefix) in steps {
            tokio::time::sleep(Duration::from_millis(wait_ms)).await;
            let snap_opt = {
                let mut eng = state.engine.lock().await;
                if eng.active_job_id != job_id {
                    None
                } else if let Ok((mut snap, _)) =
                    eng.apply_preset(source, vocal, noise, false, false, false)
                {
                    let label = snap.prediction.label.clone().unwrap_or_else(|| "?".into());
                    let pct = snap.prediction.confidence * 100.0;
                    let banner = format!("{prefix} → {label} ({pct:.1}%) en {} µs", snap.infer_us);
                    eng.last_event_banner = banner.clone();
                    snap.last_event_banner = banner;
                    Some(snap)
                } else {
                    None
                }
            };
            match snap_opt {
                Some(snap) => broadcast_snapshot(&state, &snap),
                None => return,
            }
        }

        tokio::time::sleep(Duration::from_millis(1400)).await;
        let reset_opt = {
            let mut eng = state.engine.lock().await;
            if eng.active_job_id != job_id {
                None
            } else if let Ok(mut snap) = eng.apply_reset(source, 10, 42, false) {
                let banner =
                    "🤖 Auto-demo: Memoria reiniciada → preparando entrenamiento en vivo".to_string();
                eng.last_event_banner = banner.clone();
                snap.last_event_banner = banner;
                Some(snap)
            } else {
                None
            }
        };
        match reset_opt {
            Some(snap) => broadcast_snapshot(&state, &snap),
            None => return,
        }

        tokio::time::sleep(Duration::from_millis(1200)).await;
        let train_opt = {
            let mut eng = state.engine.lock().await;
            if eng.active_job_id != job_id {
                None
            } else if eng
                .prepare_training(source, 0.5, 300, 10, 42, false, false)
                .is_ok()
            {
                let mut snap = eng.build_snapshot(true);
                let banner = "🤖 Auto-demo: Entrenando 300 épocas en vivo (α = 0.5)...".to_string();
                eng.last_event_banner = banner.clone();
                snap.last_event_banner = banner;
                Some(snap)
            } else {
                None
            }
        };
        if let Some(snap) = train_opt {
            broadcast_snapshot(&state, &snap);
            spawn_training_loop(state, 300, 35, job_id);
        }
    });
}
