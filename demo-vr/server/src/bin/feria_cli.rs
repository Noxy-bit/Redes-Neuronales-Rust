//! CLI en vivo para operar la demo educativa desde la terminal frente al jurado.
//!
//! Envía comandos reales a `demo_vr_server` vía `POST /api/cmd` y muestra en
//! consola la matriz 5×5, activaciones ocultas, MSE y probabilidades de salida
//! mientras el Monitor y los Meta Quest 3 se actualizan al instante.

use demo_vr_server::Snapshot;
use serde::Deserialize;
use std::io::{BufRead, Read, Write};
use std::net::TcpStream;
use std::process::ExitCode;
use std::time::Duration;

#[derive(Deserialize)]
struct ApiCmdResp {
    ok: bool,
    snapshot: Option<Snapshot>,
    error: Option<String>,
}

const AYUDA: &str = "\
=== FERIA CLI — Red Neuronal en Rust (Monitor + Meta Quest 3) ===

COMANDOS:
  vocal <A|E|I|O|U> [--ruido N] [--auto] [--paso-a-paso]
                                           Carga vocal 5×5 e infiere al instante (o congela en Input con --paso-a-paso)
  paso <input|forward|backprop|prediccion> Avanza una etapa del modo educativo
  lesionar <0..9>                          Enciende/apaga una neurona oculta (cirugía neuronal en vivo)
  sanar                                    Reactiva todas las neuronas ocultas lesionadas
  inspeccionar <0..9|cerrar>               Rayos X de neurona oculta (campo receptivo 5×5, z, σ(z), W₂)
  experimento <lento|optimo|caotico>       Reinicia y entrena con α = 0.05 | 0.50 | 3.50
  entrenar [--alpha A] [--epocas E] [--ocultas H] [--semilla S] [--delay MS] [--reiniciar]
                                           Entrena en vivo sobre el dataset oficial
  reiniciar [--ocultas H] [--semilla S]    Reinicia pesos aleatorios
  mision <1..4>                            Cambia el paso actual de la misión guiada
  autodemo                                 Inicia secuencia automática de stand
  estado                                   Consulta e imprime el snapshot actual
  repl                                     Modo interactivo continuo en consola
  ayuda                                    Muestra esta ayuda
";

fn server_addr() -> String {
    std::env::var("DEMO_VR_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".into())
}

fn http_request(method: &str, path: &str, body: Option<&str>) -> Result<(u16, String), String> {
    let addr = server_addr();
    let mut stream = TcpStream::connect(&addr).map_err(|e| {
        format!("No se pudo conectar a {addr} ({e}). ¿Está corriendo ./demo-vr/start_feria.sh?")
    })?;
    stream.set_read_timeout(Some(Duration::from_secs(10))).ok();

    let req = if let Some(b) = body {
        format!(
            "{method} {path} HTTP/1.1\r\nHost: {addr}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{b}",
            b.len()
        )
    } else {
        format!("{method} {path} HTTP/1.1\r\nHost: {addr}\r\nConnection: close\r\n\r\n")
    };
    stream
        .write_all(req.as_bytes())
        .map_err(|e| format!("Error enviando HTTP: {e}"))?;

    let mut raw = String::new();
    stream
        .read_to_string(&mut raw)
        .map_err(|e| format!("Error leyendo respuesta HTTP: {e}"))?;

    let (head, resp_body) = raw
        .split_once("\r\n\r\n")
        .ok_or_else(|| "Respuesta HTTP malformada".to_string())?;
    let status: u16 = head
        .lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);

    Ok((status, resp_body.to_string()))
}

fn send_cmd(payload: &serde_json::Value) -> Result<Snapshot, String> {
    let body = serde_json::to_string(payload).map_err(|e| e.to_string())?;
    let (status, resp) = http_request("POST", "/api/cmd", Some(&body))?;
    let parsed: ApiCmdResp =
        serde_json::from_str(&resp).map_err(|e| format!("JSON inválido ({status}): {e} — {resp}"))?;
    if !parsed.ok {
        return Err(parsed.error.unwrap_or_else(|| format!("Error HTTP {status}")));
    }
    parsed
        .snapshot
        .ok_or_else(|| "Respuesta sin snapshot".to_string())
}

fn get_state() -> Result<Snapshot, String> {
    let (status, resp) = http_request("GET", "/api/state", None)?;
    if status != 200 {
        return Err(format!("Error HTTP {status}: {resp}"));
    }
    serde_json::from_str::<Snapshot>(&resp).map_err(|e| format!("JSON inválido: {e}"))
}

fn bar(val: f64, width: usize) -> String {
    let clamped = val.clamp(0.0, 1.0);
    let filled = (clamped * width as f64).round() as usize;
    let empty = width.saturating_sub(filled);
    format!("{}{}", "█".repeat(filled), "░".repeat(empty))
}

fn render_snapshot(s: &Snapshot) {
    println!();
    println!(
        "┌─ SEQ #{:<4} | FASE: {:?} | ÉPOCA: {} | MSE: {:.5} | ACC: {:.1}% | RUST: {} µs",
        s.seq,
        s.step_phase,
        s.epoch,
        s.mse,
        s.accuracy * 100.0,
        s.infer_us
    );
    println!("│  {}", s.equation_note);
    if !s.fault_tolerance_note.is_empty() {
        println!("│  {}", s.fault_tolerance_note);
    }
    println!("│  Misión {}/4: {}", s.mission_step, s.mission_hint);
    println!("│  TV: {}", s.last_event_banner);
    println!("├─ Matriz 5×5 (ruido: {} bit/s)          Salidas (A-E-I-O-U):", s.noise_bits);

    for row in 0..5 {
        let mut grid_line = String::from("│    ");
        for col in 0..5 {
            let v = s.pixels.get(row * 5 + col).copied().unwrap_or(0.0);
            grid_line.push_str(if v >= 0.5 { "██" } else { "··" });
        }
        let label = s.labels.get(row).map(String::as_str).unwrap_or("?");
        let prob = s
            .prediction
            .probabilities
            .get(row)
            .copied()
            .unwrap_or(0.0);
        let winner = if s.prediction.class_index == Some(row) {
            "  <-- GANADORA"
        } else {
            ""
        };
        println!(
            "{grid_line}                   {label}: [{}] {:5.1}%{winner}",
            bar(prob, 14),
            prob * 100.0
        );
    }

    if let Some(hidden) = s.activations.get(1) {
        let preview: Vec<String> = hidden
            .iter()
            .enumerate()
            .map(|(i, v)| {
                if s.lesioned_hidden.contains(&i) {
                    format!("h{i}:[OFF]")
                } else {
                    format!("h{i}:{v:.2}")
                }
            })
            .collect();
        println!("├─ Capa oculta ({} neuronas): {}", hidden.len(), preview.join(" "));
    }

    if let Some(idx) = s.inspected_hidden
        && let Some(info) = s.hidden_inspect.get(idx)
    {
        let status = if info.lesioned { "APAGADA" } else { "ACTIVA" };
        println!(
            "├─ 🔬 Rayos X h{idx} ({status}) | z = {:+.4} | a = σ(z) = {:.4} | b = {:+.4} | Top vocal: '{}' ({:+.3})",
            info.z_val, info.activation, info.bias, info.top_vowel, info.top_vowel_weight
        );
        println!("│  Campo receptivo 5×5 (W₁ norm. [-1,+1]):    Pesos hacia salida W₂:");
        for row in 0..5 {
            let mut rf_line = String::from("│    ");
            for col in 0..5 {
                let w = info.receptive_field.get(row * 5 + col).copied().unwrap_or(0.0);
                let cell = if w >= 0.50 {
                    "++"
                } else if w >= 0.15 {
                    "+ "
                } else if w <= -0.50 {
                    "--"
                } else if w <= -0.15 {
                    "- "
                } else {
                    "· "
                };
                rf_line.push_str(cell);
            }
            let label = s.labels.get(row).map(String::as_str).unwrap_or("?");
            let w_out = info.output_weights.get(row).copied().unwrap_or(0.0);
            println!("{rf_line}                                 {label}: {w_out:+.4}");
        }
    }
    println!("└─ Sincronizado en Monitor + Meta Quest 3 (ws://{}/ws)", server_addr());
}

fn parse_vocal(token: &str) -> Result<usize, String> {
    match token.trim().to_ascii_uppercase().as_str() {
        "A" | "0" => Ok(0),
        "E" | "1" => Ok(1),
        "I" | "2" => Ok(2),
        "O" | "3" => Ok(3),
        "U" | "4" => Ok(4),
        otro => Err(format!("Vocal desconocida '{otro}'. Use A, E, I, O o U.")),
    }
}

fn parse_phase(token: &str) -> Result<&'static str, String> {
    match token.trim().to_ascii_lowercase().as_str() {
        "input" | "entrada" => Ok("input"),
        "forward" | "propagacion" => Ok("forward"),
        "backprop" | "loss_backprop" | "loss" => Ok("loss_backprop"),
        "prediccion" | "prediction" | "salida" => Ok("prediction"),
        otro => Err(format!(
            "Fase desconocida '{otro}'. Use: input | forward | backprop | prediccion."
        )),
    }
}

fn parse_experiment_preset(token: &str) -> Result<&'static str, String> {
    match token.trim().to_ascii_lowercase().as_str() {
        "lento" | "slow" => Ok("slow"),
        "optimo" | "óptimo" | "optimal" => Ok("optimal"),
        "caotico" | "caótico" | "chaotic" => Ok("chaotic"),
        otro => Err(format!(
            "Preset desconocido '{otro}'. Use: lento | optimo | caotico."
        )),
    }
}

fn poll_training_until_done(mut last_epoch: usize) -> Result<(), String> {
    loop {
        std::thread::sleep(Duration::from_millis(200));
        let cur = get_state()?;
        if cur.epoch != last_epoch || !cur.is_training {
            last_epoch = cur.epoch;
            println!(
                "  Época {:>4} | MSE: {:.5} | Exactitud: {:5.1}%",
                cur.epoch,
                cur.mse,
                cur.accuracy * 100.0
            );
        }
        if !cur.is_training {
            render_snapshot(&cur);
            break;
        }
    }
    Ok(())
}

fn parse_u64_flag(args: &[String], i: &mut usize, flag: &str) -> Result<u64, String> {
    *i += 1;
    let val = args
        .get(*i)
        .ok_or_else(|| format!("Falta valor para {flag}"))?;
    val.parse::<u64>()
        .map_err(|_| format!("Valor inválido para {flag}: {val}"))
}

fn parse_f64_flag(args: &[String], i: &mut usize, flag: &str) -> Result<f64, String> {
    *i += 1;
    let val = args
        .get(*i)
        .ok_or_else(|| format!("Falta valor para {flag}"))?;
    val.parse::<f64>()
        .map_err(|_| format!("Valor inválido para {flag}: {val}"))
}

fn run_args(args: &[String]) -> Result<bool, String> {
    if args.is_empty() {
        return Ok(false);
    }
    match args[0].as_str() {
        "ayuda" | "-h" | "--help" | "help" => {
            println!("{AYUDA}");
            Ok(true)
        }
        "estado" | "status" => {
            let snap = get_state()?;
            render_snapshot(&snap);
            Ok(true)
        }
        "vocal" => {
            let vocal_tok = args
                .get(1)
                .ok_or_else(|| {
                    "Uso: vocal <A|E|I|O|U> [--ruido N] [--auto] [--paso-a-paso]".to_string()
                })?;
            let vocal = parse_vocal(vocal_tok)?;
            let mut ruido = 0usize;
            let mut auto_step = false;
            let mut freeze_input = false;
            let mut i = 2;
            while i < args.len() {
                match args[i].as_str() {
                    "--ruido" | "-r" => {
                        ruido = parse_u64_flag(args, &mut i, "--ruido")? as usize;
                    }
                    "--auto" => auto_step = true,
                    "--paso-a-paso" | "--paso" => freeze_input = true,
                    otro => return Err(format!("Opción desconocida en vocal: {otro}")),
                }
                i += 1;
            }
            let snap = send_cmd(&serde_json::json!({
                "type": "preset",
                "source": "terminal",
                "vocal": vocal,
                "noise_bits": ruido,
                "auto_step": auto_step,
                "freeze_input": freeze_input
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "mision" | "mission" => {
            let step_tok = args
                .get(1)
                .ok_or_else(|| "Uso: mision <1..4>".to_string())?;
            let step: u8 = step_tok
                .parse()
                .map_err(|_| format!("Paso de misión inválido: {step_tok}"))?;
            let snap = send_cmd(&serde_json::json!({
                "type": "mission_step",
                "source": "terminal",
                "step": step
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "autodemo" | "demo" => {
            let snap = send_cmd(&serde_json::json!({
                "type": "demo_script",
                "source": "terminal"
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "paso" | "step" => {
            let phase_tok = args
                .get(1)
                .ok_or_else(|| "Uso: paso <input|forward|backprop|prediccion>".to_string())?;
            let phase = parse_phase(phase_tok)?;
            let snap = send_cmd(&serde_json::json!({
                "type": "step_phase",
                "source": "terminal",
                "phase": phase
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "lesionar" | "lesion" | "apagar" => {
            let idx_tok = args
                .get(1)
                .ok_or_else(|| "Uso: lesionar <0..9>".to_string())?;
            let index: usize = idx_tok
                .parse()
                .map_err(|_| format!("Índice de neurona inválido: {idx_tok}"))?;
            let snap = send_cmd(&serde_json::json!({
                "type": "toggle_lesion",
                "source": "terminal",
                "layer": 1,
                "index": index
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "sanar" | "curar" | "clear_lesions" => {
            let snap = send_cmd(&serde_json::json!({
                "type": "clear_lesions",
                "source": "terminal"
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "inspeccionar" | "inspect" | "rayosx" => {
            let tok = args
                .get(1)
                .ok_or_else(|| "Uso: inspeccionar <0..9|cerrar>".to_string())?;
            let index: Option<usize> = match tok.trim().to_ascii_lowercase().as_str() {
                "cerrar" | "off" | "null" | "none" => None,
                _ => Some(
                    tok.parse()
                        .map_err(|_| format!("Índice de neurona inválido: {tok}"))?,
                ),
            };
            let snap = send_cmd(&serde_json::json!({
                "type": "inspect_neuron",
                "source": "terminal",
                "layer": 1,
                "index": index
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "experimento" | "exp" | "experiment" => {
            let preset_tok = args
                .get(1)
                .ok_or_else(|| "Uso: experimento <lento|optimo|caotico>".to_string())?;
            let preset = parse_experiment_preset(preset_tok)?;
            let start_snap = send_cmd(&serde_json::json!({
                "type": "learning_experiment",
                "source": "terminal",
                "preset": preset
            }))?;
            println!(
                "Experimento '{}' iniciado en vivo (α={:.2}, ocultas={})...",
                preset, start_snap.alpha, start_snap.hidden
            );
            poll_training_until_done(start_snap.epoch)?;
            Ok(true)
        }
        "reiniciar" | "reset" => {
            let mut hidden = 10usize;
            let mut seed = 42u64;
            let mut i = 1;
            while i < args.len() {
                match args[i].as_str() {
                    "--ocultas" | "--hidden" => {
                        hidden = parse_u64_flag(args, &mut i, "--ocultas")? as usize;
                    }
                    "--semilla" | "--seed" => {
                        seed = parse_u64_flag(args, &mut i, "--semilla")?;
                    }
                    otro => return Err(format!("Opción desconocida en reiniciar: {otro}")),
                }
                i += 1;
            }
            let snap = send_cmd(&serde_json::json!({
                "type": "reset",
                "source": "terminal",
                "hidden": hidden,
                "seed": seed
            }))?;
            render_snapshot(&snap);
            Ok(true)
        }
        "entrenar" | "train" => {
            let mut alpha = 0.5f64;
            let mut epochs = 300usize;
            let mut hidden = 10usize;
            let mut seed = 42u64;
            let mut delay_ms = 40u64;
            let mut reset_first = false;
            let mut i = 1;
            while i < args.len() {
                match args[i].as_str() {
                    "--alpha" | "-a" => alpha = parse_f64_flag(args, &mut i, "--alpha")?,
                    "--epocas" | "--epochs" | "-e" => {
                        epochs = parse_u64_flag(args, &mut i, "--epocas")? as usize;
                    }
                    "--ocultas" | "--hidden" => {
                        hidden = parse_u64_flag(args, &mut i, "--ocultas")? as usize;
                    }
                    "--semilla" | "--seed" => seed = parse_u64_flag(args, &mut i, "--semilla")?,
                    "--delay" => delay_ms = parse_u64_flag(args, &mut i, "--delay")?,
                    "--reiniciar" | "--reset" => reset_first = true,
                    otro => return Err(format!("Opción desconocida en entrenar: {otro}")),
                }
                i += 1;
            }
            let start_snap = send_cmd(&serde_json::json!({
                "type": "train_start",
                "source": "terminal",
                "alpha": alpha,
                "epochs": epochs,
                "hidden": hidden,
                "seed": seed,
                "delay_ms": delay_ms,
                "reset_first": reset_first
            }))?;
            println!(
                "Entrenando en vivo (α={alpha}, {epochs} épocas, ocultas={hidden})..."
            );
            poll_training_until_done(start_snap.epoch)?;
            Ok(true)
        }
        "repl" => Ok(false),
        otro => Err(format!("Comando desconocido '{otro}'. Ejecute `ayuda`.")),
    }
}

fn run_repl() {
    println!("{AYUDA}");
    println!("Modo interactivo listo (escriba 'salir' para terminar).");
    let stdin = std::io::stdin();
    loop {
        print!("\nferia> ");
        let _ = std::io::stdout().flush();
        let mut line = String::new();
        match stdin.lock().read_line(&mut line) {
            Ok(0) => break,
            Ok(_) => {
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    continue;
                }
                if matches!(trimmed, "salir" | "exit" | "quit") {
                    break;
                }
                let parts: Vec<String> = trimmed.split_whitespace().map(str::to_string).collect();
                if let Err(e) = run_args(&parts) {
                    eprintln!("Error: {e}");
                }
            }
            Err(e) => {
                eprintln!("Error leyendo entrada: {e}");
                break;
            }
        }
    }
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run_args(&args) {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => {
            run_repl();
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("Error: {e}");
            ExitCode::FAILURE
        }
    }
}
