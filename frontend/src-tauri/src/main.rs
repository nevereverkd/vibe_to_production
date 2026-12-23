#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{env, fs, path::{Path, PathBuf}};
use tauri::Manager;
use tauri::http::{Method, Response, StatusCode};

const SIBLING_AVATAR: &str = "aria-upstream/frontend/public/AvatarSample_I.vrm";

fn configured_path(key: &str) -> Option<PathBuf> {
    env::var_os(key).filter(|path| !path.is_empty()).map(PathBuf::from)
}

fn private_asset(filename: &str) -> Option<PathBuf> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../private-assets").join(filename);
    path.is_file().then_some(path)
}

fn original_avatar_path() -> Option<PathBuf> {
    configured_path("NIGHTSHIFT_ARIA_FILE").or_else(|| private_asset("AvatarSample_I.vrm")).or_else(|| {
        let executable = env::current_exe().ok()?;
        Some(executable.ancestors().nth(6)?.join(SIBLING_AVATAR))
    })
}

fn local_asset(path: PathBuf, expected_size: Option<u64>) -> Option<Vec<u8>> {
    let metadata = fs::metadata(&path).ok()?;
    if !metadata.is_file() || metadata.len() > 32 * 1024 * 1024 ||
        expected_size.is_some_and(|size| metadata.len() != size) {
        return None;
    }
    fs::read(path).ok()
}

fn original_emote_path(route: &str) -> Option<PathBuf> {
    let filename = match route {
        "/emote/idle" => "Idle (3).fbx",
        "/emote/standard-idle" => "Standard Idle.fbx",
        "/emote/talking" => "Talking (1).fbx",
        "/emote/hip-hop" => "Hip Hop Dancing.fbx",
        "/emote/jumping-jacks" => "Jumping Jacks.fbx",
        "/emote/victory" => "Victory.fbx",
        _ => return None,
    };
    if configured_path("NIGHTSHIFT_ARIA_EMOTES_DIR").is_none() {
        if let Some(path) = private_asset(filename) { return Some(path); }
    }
    let directory = configured_path("NIGHTSHIFT_ARIA_EMOTES_DIR").or_else(|| {
        let executable = env::current_exe().ok()?;
        Some(executable.ancestors().nth(6)?.join("aria-upstream/frontend/public"))
    })?;
    Some(directory.join(filename))
}

fn main() {
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("nightshift-avatar", |context, request, responder| {
            let origin = if cfg!(windows) {
                "http://tauri.localhost"
            } else {
                "tauri://localhost"
            };
            let asset = match request.uri().path() {
                "/avatar/aria-2" => Some((configured_path("NIGHTSHIFT_ARIA_2_FILE").or_else(|| private_asset("aria2.vrm")).or_else(|| {
                    context.app_handle().path().download_dir().ok().map(|dir| dir.join("aria2.vrm"))
                }), Some(14_905_564), "model/gltf-binary")),
                "/avatar/sample-b" => Some((configured_path("NIGHTSHIFT_ARIA_SAMPLE_B_FILE").or_else(|| private_asset("AvatarSample_b.vrm")).or_else(|| {
                    context.app_handle().path().download_dir().ok().map(|dir| dir.join("AvatarSample_b.vrm"))
                }), Some(17_309_876), "model/gltf-binary")),
                "/avatar" => Some((original_avatar_path(), Some(13_591_812), "model/gltf-binary")),
                route => original_emote_path(route).map(|path| (Some(path), None, "application/octet-stream")),
            };
            std::thread::spawn(move || {
                let (status, mime_type, body) = if request.method() != Method::GET && asset.is_some() {
                    (StatusCode::METHOD_NOT_ALLOWED, "text/plain", Vec::new())
                } else if let Some((bytes, mime_type)) = asset.and_then(|(path, size, mime_type)| {
                    Some((local_asset(path?, size)?, mime_type))
                }) {
                    (StatusCode::OK, mime_type, bytes)
                } else {
                    (StatusCode::NOT_FOUND, "text/plain", Vec::new())
                };
                let response = Response::builder()
                    .status(status)
                    .header("Access-Control-Allow-Origin", origin)
                    .header("Content-Type", mime_type)
                    .header("Cache-Control", "no-store")
                    .body(body)
                    .expect("Could not construct the avatar response");
                responder.respond(response);
            });
        })
        .run(tauri::generate_context!())
        .expect("Could not start NightShift Studio");
}
