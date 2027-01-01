use std::{
    collections::HashMap,
    fs,
    net::SocketAddr,
    path::Path,
    sync::{atomic::Ordering, Arc},
    time::Duration,
};

use axum::{
    body::Body,
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Query, State,
    },
    http::{header, HeaderMap, StatusCode},
    response::{Html, IntoResponse, Response},
    routing::get,
    Json, Router,
};
use axum_server::tls_rustls::RustlsConfig;
use bytes::{Bytes, BytesMut};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio::sync::mpsc;
use tokio_stream::wrappers::BroadcastStream;
use tower_http::cors::{Any, CorsLayer};
use uuid::Uuid;

use crate::{
    models::{
        now_ms, DeviceCapabilities, DeviceStatus, LensInfo, StreamStats,
    },
    state::{lock, ActivePhone, Shared},
};

pub fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .route("/", get(phone_page))
        .route("/connect", get(phone_page))
        .route("/health", get(health))
        .route("/ws/phone", get(ws_phone))
        .route("/ws/viewer", get(ws_viewer))
        .route("/stream.mjpg", get(stream_mjpeg))
        .layer(
            CorsLayer::new()
                .allow_origin(Any)
                .allow_methods(Any)
                .allow_headers(Any),
        )
        .with_state(shared)
}

async fn phone_page() -> impl IntoResponse {
    (
        [
            (header::CACHE_CONTROL, "no-store, no-cache, must-revalidate"),
            (header::PRAGMA, "no-cache"),
        ],
        Html(include_str!("../assets/phone/index.html")),
    )
}

async fn health() -> Json<Value> {
    Json(json!({ "ok": true, "app": "camdesk" }))
}

async fn stream_mjpeg(
    State(shared): State<Arc<Shared>>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    if params.get("t").map(String::as_str) != Some(shared.token.as_str()) {
        return (StatusCode::UNAUTHORIZED, "Invalid stream token").into_response();
    }

    let rx = shared.frames_tx.subscribe();
    let stream = BroadcastStream::new(rx).filter_map(|result| async move {
        match result {
            Ok(frame) => {
                let header = format!(
                    "--frame\r\nContent-Type: image/jpeg\r\nContent-Length: {}\r\n\r\n",
                    frame.len()
                );
                let mut buf = BytesMut::with_capacity(header.len() + frame.len() + 2);
                buf.extend_from_slice(header.as_bytes());
                buf.extend_from_slice(&frame);
                buf.extend_from_slice(b"\r\n");
                Some(Ok::<Bytes, std::io::Error>(buf.freeze()))
            }
            // Viewers may lag behind at 60 fps; simply skip to the next fresh frame.
            Err(_) => None,
        }
    });

    Response::builder()
        .status(StatusCode::OK)
        .header(
            header::CONTENT_TYPE,
            "multipart/x-mixed-replace; boundary=frame",
        )
        .header(header::CACHE_CONTROL, "no-store, no-cache, must-revalidate")
        .header(header::PRAGMA, "no-cache")
        .header("X-Accel-Buffering", "no")
        .body(Body::from_stream(stream))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn ws_phone(
    ws: WebSocketUpgrade,
    State(shared): State<Arc<Shared>>,
    Query(params): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    if params.get("t").map(String::as_str) != Some(shared.token.as_str()) {
        return (StatusCode::UNAUTHORIZED, "Invalid pairing token").into_response();
    }
    let host = headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    let transport = if host.starts_with("localhost")
        || host.starts_with("127.0.0.1")
        || host.starts_with("[::1]")
    {
        "usb"
    } else {
        "wifi"
    };
    ws.on_upgrade(move |socket| handle_phone_socket(socket, shared, transport.to_string()))
}

/// Binary WebSocket viewer used by the desktop preview: forwards the newest JPEG frames with
/// backpressure handled by the broadcast channel (slow clients simply skip to the latest frame).
async fn ws_viewer(
    ws: WebSocketUpgrade,
    State(shared): State<Arc<Shared>>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    if params.get("t").map(String::as_str) != Some(shared.token.as_str()) {
        return (StatusCode::UNAUTHORIZED, "Invalid stream token").into_response();
    }
    ws.on_upgrade(move |socket| async move {
        let mut rx = shared.frames_tx.subscribe();
        let (mut sink, mut stream) = socket.split();

        // Send the current frame immediately so a late-joining viewer paints right away.
        let latest = { lock(&shared.latest_frame).clone() };
        if let Some((_, frame)) = latest {
            if sink.send(Message::Binary(frame)).await.is_err() {
                return;
            }
        }

        let send_task = tokio::spawn(async move {
            loop {
                match rx.recv().await {
                    Ok(frame) => {
                        if sink.send(Message::Binary(frame)).await.is_err() {
                            break;
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            }
        });

        while let Some(message) = stream.next().await {
            match message {
                Ok(Message::Close(_)) | Err(_) => break,
                _ => {}
            }
        }
        send_task.abort();
    })
}

async fn handle_phone_socket(socket: WebSocket, shared: Arc<Shared>, transport: String) {
    let id = Uuid::new_v4();
    let initial_settings = shared.current_settings();
    let (mut sink, mut stream) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();

    // A new phone replaces any previous link.
    {
        let mut active = lock(&shared.active);
        if let Some(old) = active.take() {
            let _ = old.tx.send(json!({ "type": "disconnect" }).to_string());
            if old.device.connected {
                shared.emit("device-status", DeviceStatus::default());
                shared.emit("stream-stats", StreamStats::default());
            }
        }
        *active = Some(ActivePhone {
            id,
            tx: tx.clone(),
            device: DeviceStatus::default(),
            transport: transport.clone(),
        });
    }
    shared.reset_stats();

    let welcome = json!({
        "type": "welcome",
        "transport": transport,
        "settings": initial_settings,
        "width": initial_settings.width(),
        "height": initial_settings.height(),
    });
    let _ = tx.send(welcome.to_string());

    // Writer task: forwards commands and sends a lightweight ping every two seconds.
    let writer = tokio::spawn(async move {
        let mut ping = tokio::time::interval(Duration::from_millis(2000));
        ping.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        ping.tick().await;
        loop {
            tokio::select! {
                command = rx.recv() => {
                    match command {
                        Some(text) => {
                            if sink.send(Message::Text(text.into())).await.is_err() {
                                break;
                            }
                        }
                        None => {
                            let _ = sink.send(Message::Close(None)).await;
                            break;
                        }
                    }
                }
                _ = ping.tick() => {
                    let ping_msg = json!({ "type": "ping", "t": now_ms() }).to_string();
                    if sink.send(Message::Text(ping_msg.into())).await.is_err() {
                        break;
                    }
                }
            }
        }
        let _ = sink.close().await;
    });

    while let Some(message) = stream.next().await {
        match message {
            Ok(Message::Text(text)) => {
                if let Ok(value) = serde_json::from_str::<Value>(&text) {
                    handle_phone_text(&shared, id, &value);
                }
            }
            Ok(Message::Binary(bytes)) => {
                if !bytes.is_empty() {
                    shared.record_frame(bytes);
                }
            }
            Ok(Message::Close(_)) => break,
            Ok(Message::Ping(_)) | Ok(Message::Pong(_)) => {}
            Err(_) => break,
        }
    }

    let removed = {
        let mut active = lock(&shared.active);
        if active.as_ref().map(|phone| phone.id) == Some(id) {
            active.take()
        } else {
            None
        }
    };
    if let Some(old) = removed {
        if old.device.connected {
            shared.reset_stats();
            shared.emit("device-status", DeviceStatus::default());
            shared.emit("stream-stats", StreamStats::default());
        }
    }
    writer.abort();
}

fn handle_phone_text(shared: &Arc<Shared>, id: Uuid, value: &Value) {
    match value.get("type").and_then(Value::as_str).unwrap_or("") {
        "hello" => handle_hello(shared, id, value),
        "status" => handle_status(shared, id, value),
        "control" => handle_control(shared, value),
        "pong" => {
            if let Some(sent) = value.get("t").and_then(Value::as_u64) {
                let rtt = now_ms().saturating_sub(sent).min(9999) as u32;
                shared.latency_ms.store(rtt, Ordering::Relaxed);
            }
        }
        _ => {}
    }
}

fn parse_platform(value: &Value) -> String {
    match value.get("platform").and_then(Value::as_str) {
        Some("ios") => "ios",
        Some("android") => "android",
        Some("desktop") => "desktop",
        _ => "unknown",
    }
    .to_string()
}

fn parse_lenses(value: &Value) -> Vec<LensInfo> {
    value
        .get("lenses")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| {
                    let id = item.get("id").and_then(Value::as_str)?.to_string();
                    let label: String = item
                        .get("label")
                        .and_then(Value::as_str)
                        .unwrap_or("Camera")
                        .chars()
                        .take(40)
                        .collect();
                    let facing = if item.get("facing").and_then(Value::as_str) == Some("back") {
                        "back"
                    } else {
                        "front"
                    };
                    Some(LensInfo {
                        id,
                        label,
                        facing: facing.to_string(),
                    })
                })
                .take(8)
                .collect()
        })
        .unwrap_or_default()
}

/// Local controls on the phone (lens switch, torch) stay in sync with the desktop UI.
fn handle_control(shared: &Arc<Shared>, value: &Value) {
    let action = value.get("action").and_then(Value::as_str).unwrap_or("");
    let mut next = shared.current_settings();
    match action {
        "facing" => match value.get("value").and_then(Value::as_str) {
            Some("front") => {
                next.facing = "front".into();
                next.torch = false;
            }
            Some("back") => {
                next.facing = "back".into();
            }
            _ => return,
        },
        "torch" => {
            if next.facing != "back" {
                return;
            }
            next.torch = value.get("value").and_then(Value::as_bool).unwrap_or(false);
        }
        "aspectMode" => match value.get("value").and_then(Value::as_str) {
            Some("raw") => next.aspect_mode = "raw".into(),
            Some("16:9") => next.aspect_mode = "16:9".into(),
            _ => return,
        },
        _ => return,
    }
    next.preset_id = None;
    next.sanitize();
    shared.apply_settings(next);
}

fn handle_hello(shared: &Arc<Shared>, id: Uuid, value: &Value) {
    // Read settings before locking `active` to keep a consistent lock order.
    let settings = shared.current_settings();

    let device = {
        let mut active = lock(&shared.active);
        let Some(phone) = active.as_mut() else {
            return;
        };
        if phone.id != id {
            return;
        }

        let name: String = value
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("Phone camera")
            .chars()
            .take(48)
            .collect();
        let platform = parse_platform(value);
        let battery = value
            .get("battery")
            .and_then(Value::as_u64)
            .map(|b| b.min(100) as u8);
        let lenses = parse_lenses(value);
        let capabilities = value
            .get("capabilities")
            .and_then(|caps| serde_json::from_value::<DeviceCapabilities>(caps.clone()).ok());
        let actual_width = value
            .get("actualWidth")
            .and_then(Value::as_u64)
            .map(|v| v as u32)
            .unwrap_or(settings.width());
        let actual_height = value
            .get("actualHeight")
            .and_then(Value::as_u64)
            .map(|v| v as u32)
            .unwrap_or(settings.height());
        let actual_fps = value
            .get("actualFps")
            .and_then(Value::as_u64)
            .map(|v| v as u32)
            .unwrap_or(settings.fps);

        let device = DeviceStatus {
            connected: true,
            id: id.to_string(),
            name: if name.trim().is_empty() {
                "Phone camera".into()
            } else {
                name
            },
            platform,
            battery,
            facing: settings.facing.clone(),
            lenses,
            transport: phone.transport.clone(),
            capabilities,
            connected_at: Some(now_ms()),
            actual_width,
            actual_height,
            actual_fps,
        };
        phone.device = device.clone();
        device
    };

    shared.emit("device-status", device.clone());
    shared.add_recent(&device);
    // Re-send the current controls now that the phone has identified itself.
    let _ = shared.send_phone(settings.to_phone_json());
}

fn handle_status(shared: &Arc<Shared>, id: Uuid, value: &Value) {
    let updated = {
        let mut active = lock(&shared.active);
        let Some(phone) = active.as_mut() else {
            return;
        };
        if phone.id != id || !phone.device.connected {
            return;
        }
        let device = &mut phone.device;
        if let Some(battery) = value.get("battery").and_then(Value::as_u64) {
            device.battery = Some(battery.min(100) as u8);
        }
        if let Some(facing) = value.get("facing").and_then(Value::as_str) {
            if facing == "front" || facing == "back" {
                device.facing = facing.to_string();
            }
        }
        if let Some(width) = value.get("actualWidth").and_then(Value::as_u64) {
            if width > 0 {
                device.actual_width = width as u32;
            }
        }
        if let Some(height) = value.get("actualHeight").and_then(Value::as_u64) {
            if height > 0 {
                device.actual_height = height as u32;
            }
        }
        if let Some(fps) = value.get("actualFps").and_then(Value::as_u64) {
            if fps > 0 {
                device.actual_fps = fps as u32;
            }
        }
        if value.get("lenses").is_some() {
            let lenses = parse_lenses(value);
            if !lenses.is_empty() {
                device.lenses = lenses;
            }
        }
        if let Some(caps) = value.get("capabilities") {
            if let Ok(parsed) = serde_json::from_value::<DeviceCapabilities>(caps.clone()) {
                device.capabilities = Some(parsed);
            }
        }
        device.clone()
    };
    shared.emit("device-status", updated);
}

pub fn spawn_servers(shared: Arc<Shared>, cert_pem: Vec<u8>, key_pem: Vec<u8>) {
    let app = router(shared.clone());

    let http_addr = SocketAddr::from(([0, 0, 0, 0], shared.http_port));
    let http_app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(err) = axum_server::bind(http_addr)
            .serve(http_app.into_make_service())
            .await
        {
            eprintln!("[camdesk] http relay stopped: {err}");
        }
    });

    if shared.https_port > 0 {
        let https_addr = SocketAddr::from(([0, 0, 0, 0], shared.https_port));
        let https_app = app;
        tauri::async_runtime::spawn(async move {
            match RustlsConfig::from_pem(cert_pem, key_pem).await {
                Ok(config) => {
                    if let Err(err) = axum_server::bind_rustls(https_addr, config)
                        .serve(https_app.into_make_service())
                        .await
                    {
                        eprintln!("[camdesk] https relay stopped: {err}");
                    }
                }
                Err(err) => eprintln!("[camdesk] tls config error: {err}"),
            }
        });
    }

    shared.server_running.store(true, Ordering::Relaxed);

    // Telemetry loop: emits one stats event per second while a phone is connected.
    let stats_shared = shared.clone();
    tauri::async_runtime::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(1));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        ticker.tick().await;
        loop {
            ticker.tick().await;
            if stats_shared.has_active_phone() {
                let stats = stats_shared.take_stats(true);
                stats_shared.emit("stream-stats", stats);
            }
        }
    });
}

/// Pick a free consecutive HTTP/HTTPS port pair starting at 4747.
pub fn pick_ports() -> (u16, u16) {
    for base in (4747u16..4860).step_by(2) {
        let http = std::net::TcpListener::bind(("0.0.0.0", base));
        let https = std::net::TcpListener::bind(("0.0.0.0", base + 1));
        if let (Ok(http), Ok(https)) = (http, https) {
            drop(http);
            drop(https);
            return (base, base + 1);
        }
    }
    (4747, 4748)
}

/// Choose the most likely LAN IPv4 address, preferring real Wi-Fi / Ethernet adapters.
pub fn detect_lan_ip() -> String {
    let mut candidates: Vec<(i32, String)> = Vec::new();
    if let Ok(interfaces) = if_addrs::get_if_addrs() {
        for iface in interfaces {
            if let std::net::IpAddr::V4(v4) = iface.addr.ip() {
                if v4.is_loopback() || v4.is_link_local() {
                    continue;
                }
                let ip = v4.to_string();
                let name = iface.name.to_lowercase();
                let mut score = 40;
                if ip.starts_with("192.168.") {
                    score += 40;
                } else if ip.starts_with("10.") {
                    score += 28;
                } else if ip.starts_with("172.") {
                    score += 22;
                }
                for bad in [
                    "vethernet",
                    "wsl",
                    "hyper-v",
                    "vmware",
                    "virtualbox",
                    "tailscale",
                    "zerotier",
                    "docker",
                    "loopback",
                    "bluetooth",
                    "tun",
                    "tap",
                    "wireguard",
                ] {
                    if name.contains(bad) {
                        score -= 90;
                    }
                }
                for good in ["wi-fi", "wifi", "wlan", "ethernet", "eth"] {
                    if name.contains(good) {
                        score += 8;
                    }
                }
                candidates.push((score, ip));
            }
        }
    }
    candidates.sort_by(|a, b| b.0.cmp(&a.0));
    candidates
        .first()
        .map(|(_, ip)| ip.clone())
        .unwrap_or_else(|| "127.0.0.1".to_string())
}

/// Load the persisted self-signed TLS certificate, regenerating it if the LAN IP changed.
pub fn ensure_tls_cert(config_dir: &Path, lan_ip: &str) -> (Vec<u8>, Vec<u8>) {
    let cert_path = config_dir.join("cert.pem");
    let key_path = config_dir.join("key.pem");
    let ip_path = config_dir.join("cert.ip");

    if cert_path.exists() && key_path.exists() {
        let same_ip = fs::read_to_string(&ip_path)
            .map(|saved| saved.trim() == lan_ip)
            .unwrap_or(false);
        if same_ip {
            if let (Ok(cert), Ok(key)) = (fs::read(&cert_path), fs::read(&key_path)) {
                return (cert, key);
            }
        }
    }

    let mut san = vec!["localhost".to_string(), "127.0.0.1".to_string()];
    if lan_ip != "127.0.0.1" && !lan_ip.is_empty() {
        san.push(lan_ip.to_string());
    }
    let params = match rcgen::CertificateParams::new(san) {
        Ok(mut params) => {
            params
                .distinguished_name
                .push(rcgen::DnType::CommonName, "CamDesk Local Camera");
            params
                .distinguished_name
                .push(rcgen::DnType::OrganizationName, "CamDesk");
            params
        }
        Err(_) => rcgen::CertificateParams::default(),
    };

    match (rcgen::KeyPair::generate(), params) {
        (Ok(key_pair), params) => match params.self_signed(&key_pair) {
            Ok(cert) => {
                let cert_pem = cert.pem();
                let key_pem = key_pair.serialize_pem();
                let _ = fs::write(&cert_path, cert_pem.as_bytes());
                let _ = fs::write(&key_path, key_pem.as_bytes());
                let _ = fs::write(&ip_path, lan_ip.as_bytes());
                (cert_pem.into_bytes(), key_pem.into_bytes())
            }
            Err(err) => {
                eprintln!("[camdesk] failed to sign certificate: {err}");
                (Vec::new(), Vec::new())
            }
        },
        (Err(err), _) => {
            eprintln!("[camdesk] failed to generate key pair: {err}");
            (Vec::new(), Vec::new())
        }
    }
}

/// Build a pairing token: six characters, easy to read aloud and type.
pub fn generate_token() -> String {
    use rand::Rng;
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    (0..6)
        .map(|_| ALPHABET[rng.gen_range(0..ALPHABET.len())] as char)
        .collect()
}

