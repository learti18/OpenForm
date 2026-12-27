#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    borrow::Cow,
    fs,
    path::{Path, PathBuf},
    time::Duration,
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::WindowBuilder,
};
use wry::{http::Response, NewWindowResponse, WebContext, WebViewBuilder};

const HTML: &[u8] = include_bytes!("../../dist/index.html");
const MAX: usize = 65_000_000;
#[derive(Deserialize)]
struct Request {
    id: u32,
    #[serde(flatten)]
    action: Action,
}
#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Action {
    Boot,
    Ready,
    Open,
    Recover { data: String },
    Save { name: String, data: String },
    Export { name: String, data: String },
    Inspect { vertices: Vec<f64> },
}
struct Session {
    home: PathBuf,
    startup: Option<PathBuf>,
    smoke: bool,
}
fn read_model(path: &Path) -> Result<String, String> {
    if path.metadata().map_err(|e| e.to_string())?.len() > MAX as u64 {
        return Err("Model exceeds 65 MB".into());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}
fn save_dialog(name: &str, bytes: &[u8], project: bool) -> Result<Value, String> {
    let name = Path::new(name)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled.openform");
    let ext = name.rsplit('.').next().unwrap_or("");
    if project && ext != "openform"
        || !matches!(
            ext,
            "openform" | "png" | "obj" | "stl" | "svg" | "glb" | "csv" | "dxf"
        )
    {
        return Err("Unsupported file type".into());
    }
    let Some(mut path) = rfd::FileDialog::new()
        .set_title("Save from OpenForm")
        .set_file_name(name)
        .add_filter(ext.to_uppercase(), &[ext])
        .save_file()
    else {
        return Ok(Value::Null);
    };
    if path.extension().is_none() {
        path.set_extension(ext);
    }
    if !path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(ext))
    {
        return Err(format!("Choose a .{ext} file"));
    }
    openform::write_atomic(&path, bytes).map_err(|e| e.to_string())?;
    Ok(json!(path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()))
}
impl Session {
    fn handle(&mut self, action: Action) -> Result<Value, String> {
        let recovery = self.home.join("recovery.openform");
        match action {
            Action::Boot => {
                if let Some(path) = self.startup.take() {
                    return read_model(&path).map(Value::String);
                }
                if !self.smoke && recovery.is_file() {
                    return read_model(&recovery).map(Value::String);
                }
                Ok(Value::Null)
            }
            Action::Ready => {
                if self.smoke {
                    std::process::exit(0)
                }
                Ok(Value::Null)
            }
            Action::Open => {
                let Some(path) = rfd::FileDialog::new()
                    .set_title("Open a project or import a model")
                    .add_filter(
                        "OpenForm and models",
                        &["openform", "json", "stl", "obj", "dae"],
                    )
                    .pick_file()
                else {
                    return Ok(Value::Null);
                };
                if path.metadata().map_err(|e| e.to_string())?.len() > MAX as u64 {
                    return Err("Model exceeds 65 MB".into());
                }
                let data = fs::read(&path).map_err(|e| e.to_string())?;
                Ok(
                    json!({"name":path.file_name().unwrap_or_default().to_string_lossy(),"data":STANDARD.encode(data)}),
                )
            }
            Action::Recover { data } => {
                if data.len() > MAX {
                    return Err("Save a smaller project to enable recovery".into());
                }
                openform::write_atomic(&recovery, data.as_bytes()).map_err(|e| e.to_string())?;
                Ok(Value::Null)
            }
            Action::Save { name, data } => {
                if data.len() > MAX {
                    return Err("Project exceeds the file reader limit".into());
                }
                save_dialog(&name, data.as_bytes(), true)
            }
            Action::Export { name, data } => save_dialog(
                &name,
                &STANDARD.decode(data).map_err(|e| e.to_string())?,
                false,
            ),
            Action::Inspect { vertices } => openform::inspect(&vertices).map(|r| json!(r)),
        }
    }
}
fn run() -> Result<(), Box<dyn std::error::Error>> {
    let input = std::env::args_os().nth(1);
    let smoke = input.as_deref() == Some(std::ffi::OsStr::new("--smoke-test"));
    let temp = if smoke {
        Some(tempfile::tempdir()?)
    } else {
        None
    };
    let home = match &temp {
        Some(t) => t.path().to_path_buf(),
        None => PathBuf::from(
            std::env::var_os("LOCALAPPDATA")
                .ok_or("Local application data folder is unavailable")?,
        )
        .join("OpenForm"),
    };
    fs::create_dir_all(&home)?;
    let mut session = Session {
        home: home.clone(),
        smoke,
        startup: input.map(PathBuf::from).filter(|p| {
            p.extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("openform"))
        }),
    };
    let events = EventLoopBuilder::<String>::with_user_event().build();
    let proxy = events.create_proxy();
    let window = WindowBuilder::new()
        .with_title("OpenForm")
        .with_inner_size(LogicalSize::new(1440., 900.))
        .with_min_inner_size(LogicalSize::new(900., 600.))
        .with_visible(!smoke)
        .build(&events)?;
    let mut context = WebContext::new(Some(home.join("WebView")));
    let view=WebViewBuilder::new_with_web_context(&mut context)
 .with_custom_protocol("openform".into(),|_,_|Response::builder().header("Content-Type","text/html; charset=utf-8")
 .header("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src data: blob:; worker-src blob:")
 .body(Cow::Borrowed(HTML)).unwrap())
 .with_navigation_handler(|url|matches!(url.as_str(),"http://openform.localhost/"|"openform://localhost/"|"openform://localhost"))
 .with_new_window_req_handler(|_,_|NewWindowResponse::Deny)
 .with_initialization_script(format!("window.openFormDesktop = {{smoke:{smoke}}}"))
 .with_ipc_handler(move |req|{let _=proxy.send_event(req.into_body());})
 .with_devtools(cfg!(debug_assertions))
 .with_url("openform://localhost/")
 .build(&window)?;
    if smoke {
        std::thread::spawn(|| {
            std::thread::sleep(Duration::from_secs(45));
            std::process::exit(3)
        });
    }
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        let _keep_alive = (&window, &context, &temp);
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => *flow = ControlFlow::Exit,
            Event::UserEvent(raw) => {
                if let Ok(req) = serde_json::from_str::<Request>(&raw) {
                    let reply = match session.handle(req.action) {
                        Ok(value) => json!({"id":req.id,"value":value}),
                        Err(error) => json!({"id":req.id,"error":error}),
                    };
                    let _ = view.evaluate_script(&format!("window.openFormReply({reply})"));
                }
            }
            _ => {}
        }
    })
}
fn main() {
    if let Err(e) = run() {
        if !std::env::args_os().any(|a| a == "--smoke-test") {
            rfd::MessageDialog::new()
                .set_title("OpenForm startup failed")
                .set_description(format!(
                    "{e}. Check Microsoft Edge WebView2 and your graphics settings."
                ))
                .show();
        }
        std::process::exit(1)
    }
}
