use axum::{
    http::{header, HeaderValue, Method, StatusCode},
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use socketioxide::{
    extract::{Data, SocketRef},
    handler::ConnectHandler,
    SocketIo,
};
use std::time::Duration;
use tower_http::cors::CorsLayer;
use tracing::{info, warn, Level};
use tracing_subscriber::FmtSubscriber;
use uuid::Uuid;

#[derive(Serialize)]
struct HealthResponse {
    status: String,
    timestamp: String,
    request_id: String,
}

#[derive(Serialize)]
struct ApiRootResponse {
    message: String,
    version: String,
    request_id: String,
}

#[derive(Debug, Deserialize, Serialize)]
struct AITask {
    id: String,
    #[serde(rename = "type")]
    task_type: String,
    data: serde_json::Value,
    #[serde(rename = "roomId")]
    room_id: Option<String>,
    #[serde(rename = "createdAt")]
    created_at: i64,
}

struct AuthError(&'static str);

impl std::fmt::Display for AuthError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for i in 0..a.len() {
        diff |= a[i] ^ b[i];
    }
    diff == 0
}

/// The room a socket is bound to, taken from the handshake query string.
/// Validated as a UUID so arbitrary room names cannot be joined.
fn bound_room(socket: &SocketRef) -> Option<String> {
    let uri = &socket.req_parts().uri;
    let query = uri.query()?;
    for pair in query.split('&') {
        let mut parts = pair.splitn(2, '=');
        if parts.next()? == "room" {
            let value = parts.next()?.to_string();
            if Uuid::parse_str(&value).is_ok() {
                return Some(value);
            }
        }
    }
    None
}

/// Connect middleware: requires the shared token sent as the Socket.IO `auth`
/// value (a string) and a valid room in the query string.
fn auth_middleware(socket: SocketRef, Data(auth): Data<serde_json::Value>) -> Result<(), AuthError> {
    // Accept either `auth: "token"` or `auth: { "token": "..." }`.
    let token = match &auth {
        serde_json::Value::String(value) => value.clone(),
        serde_json::Value::Object(map) => map
            .get("token")
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_string(),
        _ => String::new(),
    };
    let expected = std::env::var("SOCKET_AUTH_TOKEN").unwrap_or_default();
    if expected.len() < 24 || !constant_time_eq(&token, &expected) {
        warn!("Rejected socket connection: bad auth token");
        return Err(AuthError("Unauthorized"));
    }
    if bound_room(&socket).is_none() {
        warn!("Rejected socket connection: missing/invalid room");
        return Err(AuthError("Missing room"));
    }
    Ok(())
}

async fn health_handler() -> impl IntoResponse {
    let response = HealthResponse {
        status: "healthy".to_string(),
        timestamp: Utc::now().to_rfc3339(),
        request_id: Uuid::new_v4().to_string(),
    };
    (StatusCode::OK, Json(response))
}

async fn api_root_handler() -> impl IntoResponse {
    let response = ApiRootResponse {
        message: "DuoConnect API Server (Rust)".to_string(),
        version: "1.0.0".to_string(),
        request_id: Uuid::new_v4().to_string(),
    };
    (StatusCode::OK, Json(response))
}

fn on_connect(socket: SocketRef, Data(_): Data<serde_json::Value>) {
    let room = match bound_room(&socket) {
        Some(room) => room,
        None => {
            // Middleware should have rejected this; fail closed.
            return;
        }
    };

    if let Err(err) = socket.join(room.clone()) {
        warn!("Could not join room {}: {:?}", room, err);
        return;
    }
    info!("Socket {} connected to room {}", socket.id, room);

    // Room binding is fixed at connect time; client-supplied room ids are ignored.
    socket.on("join-room", |socket: SocketRef, _: Data<serde_json::Value>| {
        info!("Socket {} room join ignored (bound at connect)", socket.id);
    });

    socket.on("leave-room", |socket: SocketRef, _: Data<serde_json::Value>| {
        info!("Socket {} room leave ignored (bound at connect)", socket.id);
    });

    let ai_room = room.clone();
    socket.on("ai-memory-summary", move |socket: SocketRef, _: Data<serde_json::Value>| {
        let room_id = ai_room.clone();
        tokio::spawn(async move {
            let task_id = Uuid::new_v4().to_string();

            let _ = socket.within(room_id.clone()).emit(
                "ai-thinking",
                serde_json::json!({
                    "taskId": task_id,
                    "type": "memory-summary",
                    "timestamp": Utc::now().timestamp_millis()
                }),
            );

            for i in 1..=5 {
                tokio::time::sleep(Duration::from_millis(200)).await;
                let _ = socket.within(room_id.clone()).emit(
                    "ai-progress",
                    serde_json::json!({
                        "taskId": task_id,
                        "type": "memory-summary",
                        "progress": i * 20,
                        "message": format!("Analyzing shared memories... Part {}/5", i),
                        "timestamp": Utc::now().timestamp_millis()
                    }),
                );
            }

            let _ = socket.within(room_id.clone()).emit(
                "ai-complete",
                serde_json::json!({
                    "taskId": task_id,
                    "type": "memory-summary",
                    "result": {
                        "summary": "You've shared many beautiful moments recently! Your bond continues to grow stronger.",
                        "highlights": ["Frequent heart reactions", "Shared many photos in the morning", "Active late-night chats"]
                    },
                    "duration": 1000,
                    "timestamp": Utc::now().timestamp_millis()
                }),
            );
        });
    });

    let task_room = room.clone();
    socket.on("queue-ai-task", move |socket: SocketRef, Data(task): Data<AITask>| {
        // The client cannot target another room: messages are scoped to the
        // room this socket authenticated into.
        info!("AI Task queued: {} for bound room {}", task.id, task_room);
        let room_id = task_room.clone();

        tokio::spawn(async move {
            let _ = socket.within(room_id.clone()).emit(
                "ai-thinking",
                serde_json::json!({
                    "taskId": task.id,
                    "type": task.task_type,
                    "timestamp": Utc::now().timestamp_millis()
                }),
            );

            for i in 1..=5 {
                tokio::time::sleep(Duration::from_millis(200)).await;
                let _ = socket.within(room_id.clone()).emit(
                    "ai-progress",
                    serde_json::json!({
                        "taskId": task.id,
                        "type": task.task_type,
                        "progress": i * 20,
                        "message": format!("Processing step {}/5...", i),
                        "timestamp": Utc::now().timestamp_millis()
                    }),
                );
            }

            let _ = socket.within(room_id.clone()).emit(
                "ai-complete",
                serde_json::json!({
                    "taskId": task.id,
                    "type": task.task_type,
                    "result": { "success": true },
                    "duration": 1000,
                    "timestamp": Utc::now().timestamp_millis()
                }),
            );
        });
    });
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let subscriber = FmtSubscriber::builder()
        .with_max_level(Level::INFO)
        .finish();
    tracing::subscriber::set_global_default(subscriber)?;

    let token = std::env::var("SOCKET_AUTH_TOKEN").unwrap_or_default();
    if token.len() < 24 {
        return Err("SOCKET_AUTH_TOKEN must be set to a random value of at least 24 characters".into());
    }

    let (layer, io) = SocketIo::new_layer();
    io.ns("/", on_connect.with(auth_middleware));

    let mut app = Router::new()
        .route("/health", get(health_handler))
        .route("/api", get(api_root_handler))
        .layer(layer);

    // CORS: only the configured app origin, never `*`.
    if let Ok(origin) = std::env::var("SOCKET_CORS_ORIGIN") {
        if let Ok(value) = HeaderValue::from_str(&origin) {
            app = app.layer(
                CorsLayer::new()
                    .allow_origin(value)
                    .allow_methods([Method::GET, Method::POST])
                    .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION]),
            );
        }
    }

    let port = std::env::var("PORT").unwrap_or_else(|_| "3000".to_string());
    let addr = format!("0.0.0.0:{}", port);
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    info!("Rust server listening on http://{}", addr);

    axum::serve(listener, app).await?;

    Ok(())
}
