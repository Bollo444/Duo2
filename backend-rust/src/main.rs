use axum::{
    http::StatusCode,
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use socketioxide::{
    extract::{Data, SocketRef},
    SocketIo,
};
use std::time::Duration;
use tower_http::cors::CorsLayer;
use tracing::{info, Level};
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
    info!("Socket connected: {}", socket.id);

    socket.on("join-room", |socket: SocketRef, Data(room_id): Data<String>| {
        info!("Socket {} joining room: {}", socket.id, room_id);
        let _ = socket.leave_all();
        let _ = socket.join(room_id.clone());
        let _ = socket.to(room_id.clone()).emit("user-joined", serde_json::json!({
            "socketId": socket.id.to_string(),
            "roomId": room_id
        }));
    });

    socket.on("leave-room", |socket: SocketRef, Data(room_id): Data<String>| {
        info!("Socket {} leaving room: {}", socket.id, room_id);
        let _ = socket.leave(room_id.clone());
        let _ = socket.to(room_id.clone()).emit("user-left", serde_json::json!({
            "socketId": socket.id.to_string(),
            "roomId": room_id
        }));
    });

    socket.on("ai-memory-summary", |socket: SocketRef, Data(room_id): Data<String>| {
        info!("AI Memory Summary requested for room: {}", room_id);
        tokio::spawn(async move {
            let task_id = Uuid::new_v4().to_string();

            // AI Thinking
            let _ = socket.within(room_id.clone()).emit("ai-thinking", serde_json::json!({
                "taskId": task_id,
                "type": "memory-summary",
                "timestamp": Utc::now().timestamp_millis()
            }));

            // Simulate fast Rust inference processing
            for i in 1..=5 {
                tokio::time::sleep(Duration::from_millis(200)).await;
                let _ = socket.within(room_id.clone()).emit("ai-progress", serde_json::json!({
                    "taskId": task_id,
                    "type": "memory-summary",
                    "progress": i * 20,
                    "message": format!("Analyzing shared memories... Part {}/5", i),
                    "timestamp": Utc::now().timestamp_millis()
                }));
            }

            // AI Complete
            let _ = socket.within(room_id.clone()).emit("ai-complete", serde_json::json!({
                "taskId": task_id,
                "type": "memory-summary",
                "result": {
                    "summary": "You've shared many beautiful moments recently! Your bond continues to grow stronger. 💕",
                    "highlights": ["Frequent heart reactions", "Shared many photos in the morning", "Active late-night chats"]
                },
                "duration": 1000,
                "timestamp": Utc::now().timestamp_millis()
            }));
        });
    });

    socket.on("queue-ai-task", |socket: SocketRef, Data(task): Data<AITask>| {
        info!("AI Task queued: {} for room: {:?}", task.id, task.room_id);
        let room_id = task.room_id.clone();

        tokio::spawn(async move {
            if let Some(ref r_id) = room_id {
                let _ = socket.within(r_id.clone()).emit("ai-thinking", serde_json::json!({
                    "taskId": task.id,
                    "type": task.task_type,
                    "timestamp": Utc::now().timestamp_millis()
                }));

                // Simulate processing
                for i in 1..=5 {
                    tokio::time::sleep(Duration::from_millis(200)).await;
                    let _ = socket.within(r_id.clone()).emit("ai-progress", serde_json::json!({
                        "taskId": task.id,
                        "type": task.task_type,
                        "progress": i * 20,
                        "message": format!("Processing step {}/5...", i),
                        "timestamp": Utc::now().timestamp_millis()
                    }));
                }

                let _ = socket.within(r_id.clone()).emit("ai-complete", serde_json::json!({
                    "taskId": task.id,
                    "type": task.task_type,
                    "result": { "success": true },
                    "duration": 1000,
                    "timestamp": Utc::now().timestamp_millis()
                }));
            }
        });
    });
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let subscriber = FmtSubscriber::builder()
        .with_max_level(Level::INFO)
        .finish();
    tracing::subscriber::set_global_default(subscriber)?;

    let (layer, io) = SocketIo::new_layer();

    io.ns("/", on_connect);

    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/api", get(api_root_handler))
        .layer(layer)
        .layer(CorsLayer::permissive());

    let port = std::env::var("PORT").unwrap_or_else(|_| "3000".to_string());
    let addr = format!("0.0.0.0:{}", port);
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    info!("🚀 Rust Server is running on http://{}", addr);

    axum::serve(listener, app).await?;

    Ok(())
}
