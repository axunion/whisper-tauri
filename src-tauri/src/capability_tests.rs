//! Checks that `capabilities/default.json` allows every Tauri API the frontend
//! imports. A missing permission otherwise shows up only at runtime, as a
//! rejected promise that a `catch` can hide.
//!
//! Scopes (which paths a file command may touch) and `deny-*` permissions are
//! not checked here.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use tauri::utils::acl::{capability::Capability, manifest::Manifest, resolved::Resolved};
use tauri::utils::platform::Target;

/// The IPC commands behind each API the frontend uses, as `<module>#<name>`.
/// Methods of the objects returned by `getCurrentWindow` and
/// `getCurrentWebview` are listed under the module that exports the getter.
const API_COMMANDS: &[(&str, &[&str])] = &[
    ("api/app#getVersion", &["app|version"]),
    // Commands of the app itself need no permission.
    ("api/core#convertFileSrc", &[]),
    ("api/core#invoke", &[]),
    ("api/event#*", &["event|listen", "event|unlisten"]),
    ("api/webview#getCurrentWebview", &[]),
    (
        "api/webview#onDragDropEvent",
        &["event|listen", "event|unlisten"],
    ),
    ("api/window#LogicalSize", &[]),
    ("api/window#center", &["window|center"]),
    ("api/window#getCurrentWindow", &[]),
    ("api/window#isFocused", &["window|is_focused"]),
    // The API destroys the window itself once the handler lets the close pass.
    (
        "api/window#onCloseRequested",
        &["event|listen", "event|unlisten", "window|destroy"],
    ),
    ("api/window#setMinSize", &["window|set_min_size"]),
    ("api/window#setSize", &["window|set_size"]),
    ("api/window#show", &["window|show"]),
    (
        "plugin-clipboard-manager#writeText",
        &["clipboard-manager|write_text"],
    ),
    ("plugin-dialog#confirm", &["dialog|message"]),
    ("plugin-dialog#open", &["dialog|open"]),
    ("plugin-dialog#save", &["dialog|save"]),
    ("plugin-fs#copyFile", &["fs|copy_file"]),
    ("plugin-fs#writeTextFile", &["fs|write_text_file"]),
    (
        "plugin-notification#sendNotification",
        &["notification|notify"],
    ),
    ("plugin-opener#openUrl", &["opener|open_url"]),
    (
        "plugin-store#LazyStore",
        &["store|load", "store|get", "store|set", "store|save"],
    ),
];

/// Directories whose code never runs against the real IPC.
const EXCLUDED_DIRS: [&str; 3] = ["__tests__", "src/test", "src/mock"];

/// Collects the frontend's sources, leaving out its tests and mocks.
fn read_sources(dir: &Path, sources: &mut Vec<String>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            if !EXCLUDED_DIRS.iter().any(|dir| path.ends_with(dir)) {
                read_sources(&path, sources);
            }
        } else if path.extension().is_some_and(|e| e == "ts" || e == "tsx") {
            sources.push(std::fs::read_to_string(&path).unwrap());
        }
    }
}

fn is_ident(c: char) -> bool {
    c.is_alphanumeric() || c == '_' || c == '$'
}

/// The `@tauri-apps` APIs a source uses, as `<module>#<name>`.
fn used_apis(source: &str) -> BTreeSet<String> {
    let mut apis = BTreeSet::new();
    for (at, marker) in source.match_indices("from \"@tauri-apps/") {
        let module = source[at + marker.len()..].split('"').next().unwrap();
        let clause = source[..at].rsplit("import ").next().unwrap().trim();
        if clause.starts_with("type ") {
            continue;
        }
        if clause.starts_with('*') {
            apis.insert(format!("{module}#*"));
            continue;
        }
        for name in clause.trim_matches(['{', '}']).split(',').map(str::trim) {
            if !name.is_empty() && !name.starts_with("type ") {
                let exported = name.split(" as ").next().unwrap();
                apis.insert(format!("{module}#{exported}"));
            }
        }
    }
    for (module, getter) in [
        ("api/window", "getCurrentWindow()"),
        ("api/webview", "getCurrentWebview()"),
    ] {
        for method in called_methods(source, getter) {
            apis.insert(format!("{module}#{method}"));
        }
    }
    apis
}

/// The methods a source calls on the object `getter` returns, directly or
/// through a `const`.
fn called_methods<'a>(source: &'a str, getter: &'a str) -> BTreeSet<&'a str> {
    let mut receivers = vec![getter];
    for (at, _) in source.match_indices(getter) {
        // `const win = getCurrentWindow();`, with or without a type.
        if !source[at + getter.len()..].starts_with(';') {
            continue;
        }
        if let Some(binding) = source[..at].trim_end().strip_suffix('=') {
            let declared = binding.rsplit("const ").next().unwrap();
            receivers.push(declared.split(|c| !is_ident(c)).next().unwrap());
        }
    }
    let mut methods = BTreeSet::new();
    for receiver in receivers {
        for (at, _) in source.match_indices(receiver) {
            // The formatter may put the dot on the next line.
            let after = source[at + receiver.len()..].trim_start();
            let Some(call) = after.strip_prefix('.') else {
                continue;
            };
            if !source[..at].ends_with(is_ident) {
                methods.insert(call.split(|c| !is_ident(c)).next().unwrap());
            }
        }
    }
    methods
}

#[test]
fn capabilities_allow_every_api_the_frontend_uses() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    // Written by the build script from the plugins' own permission files.
    let manifests = std::fs::read(Path::new(env!("OUT_DIR")).join("acl-manifests.json")).unwrap();
    let manifests: BTreeMap<String, Manifest> = serde_json::from_slice(&manifests).unwrap();
    let capability = std::fs::read(root.join("capabilities/default.json")).unwrap();
    let capability: Capability = serde_json::from_slice(&capability).unwrap();
    let capabilities = BTreeMap::from([(capability.identifier.clone(), capability)]);
    let allowed = Resolved::resolve(&manifests, capabilities, Target::current())
        .unwrap()
        .allowed_commands;

    let mut sources = Vec::new();
    read_sources(&root.join("../src"), &mut sources);
    let used: BTreeSet<String> = sources.iter().flat_map(|s| used_apis(s)).collect();

    let mut problems = Vec::new();
    for api in &used {
        match API_COMMANDS.iter().find(|(known, _)| known == api) {
            None => problems.push(format!("{api}: list its commands in API_COMMANDS")),
            Some((_, commands)) => problems.extend(
                commands
                    .iter()
                    .filter(|command| !allowed.contains_key(&format!("plugin:{command}")))
                    .map(|command| {
                        format!("{api}: {command} is not allowed by capabilities/default.json")
                    }),
            ),
        }
    }
    for (known, _) in API_COMMANDS {
        if !used.contains(*known) {
            problems.push(format!(
                "{known}: no longer used, remove it from API_COMMANDS"
            ));
        }
    }
    assert!(problems.is_empty(), "{}", problems.join("\n"));
}

#[test]
fn called_methods_finds_methods_however_the_call_is_written() {
    for source in [
        "getCurrentWindow().setTitle(x);",
        "getCurrentWindow()\n  .setTitle(x)\n  .catch(log);",
        "const win = getCurrentWindow();\nawait win.setTitle(x);",
        "const win: Window = getCurrentWindow();\nwin\n  .setTitle(x);",
    ] {
        let methods = called_methods(source, "getCurrentWindow()");
        assert!(methods.contains("setTitle"), "missed in: {source}");
    }
}
