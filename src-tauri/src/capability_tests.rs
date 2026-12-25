//! Checks that `capabilities/default.json` allows every Tauri API the frontend
//! imports. A missing permission otherwise shows up only at runtime, as a
//! rejected promise that a `catch` can hide.
//!
//! Scopes (which paths a file command may touch) and `deny-*` permissions are
//! not checked here.

use std::collections::BTreeSet;
use std::path::Path;

use serde_json::Value;

/// The IPC commands behind each API the frontend uses, as `<module>#<name>`.
/// Methods of the objects returned by `getCurrentWindow` and
/// `getCurrentWebview` are listed under the module that exports the getter.
const API_COMMANDS: &[(&str, &[&str])] = &[
    ("api/app#getVersion", &["core:app|version"]),
    // Commands of the app itself need no permission.
    ("api/core#convertFileSrc", &[]),
    ("api/core#invoke", &[]),
    ("api/event#*", &["core:event|listen", "core:event|unlisten"]),
    ("api/webview#getCurrentWebview", &[]),
    (
        "api/webview#onDragDropEvent",
        &["core:event|listen", "core:event|unlisten"],
    ),
    ("api/window#LogicalSize", &[]),
    ("api/window#center", &["core:window|center"]),
    ("api/window#getCurrentWindow", &[]),
    ("api/window#isFocused", &["core:window|is_focused"]),
    // The API destroys the window itself once the handler lets the close pass.
    (
        "api/window#onCloseRequested",
        &[
            "core:event|listen",
            "core:event|unlisten",
            "core:window|destroy",
        ],
    ),
    ("api/window#setMinSize", &["core:window|set_min_size"]),
    ("api/window#setSize", &["core:window|set_size"]),
    ("api/window#show", &["core:window|show"]),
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

/// Collects the frontend's sources, leaving out its tests.
fn read_sources(dir: &Path, sources: &mut Vec<String>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            if !path.ends_with("__tests__") && !path.ends_with("src/test") {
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
        for receiver in receivers {
            for (at, _) in source.match_indices(receiver) {
                // The formatter may put the dot on the next line.
                let after = source[at + receiver.len()..].trim_start();
                let Some(call) = after.strip_prefix('.') else {
                    continue;
                };
                if source[..at].ends_with(is_ident) {
                    continue;
                }
                let method = call.split(|c| !is_ident(c)).next().unwrap();
                apis.insert(format!("{module}#{method}"));
            }
        }
    }
    apis
}

/// Adds the commands `permission` allows, following permission sets.
/// `plugin` is the one an unprefixed permission belongs to.
fn collect_allowed(
    manifests: &Value,
    plugin: &str,
    permission: &str,
    allowed: &mut BTreeSet<String>,
) {
    let (plugin, name) = permission.rsplit_once(':').unwrap_or((plugin, permission));
    let manifest = &manifests[plugin];
    let set = if name == "default" {
        &manifest["default_permission"]
    } else {
        &manifest["permission_sets"][name]
    };
    if let Some(members) = set["permissions"].as_array() {
        for member in members {
            collect_allowed(manifests, plugin, member.as_str().unwrap(), allowed);
        }
        return;
    }
    let commands = manifest["permissions"][name]["commands"]["allow"].as_array();
    for command in commands.into_iter().flatten() {
        allowed.insert(format!("{plugin}|{}", command.as_str().unwrap()));
    }
}

fn read_json(path: &Path) -> Value {
    serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
}

#[test]
fn capabilities_allow_every_api_the_frontend_uses() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    // Written by the build script from the plugins' own permission files.
    let manifests = read_json(&Path::new(env!("OUT_DIR")).join("acl-manifests.json"));
    let capability = read_json(&root.join("capabilities/default.json"));
    let mut allowed = BTreeSet::new();
    for permission in capability["permissions"].as_array().unwrap() {
        let identifier = permission["identifier"].as_str().or(permission.as_str());
        collect_allowed(&manifests, "", identifier.unwrap(), &mut allowed);
    }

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
                    .filter(|command| !allowed.contains(**command))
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
fn used_apis_finds_methods_however_the_call_is_written() {
    let window_import = "import { getCurrentWindow } from \"@tauri-apps/api/window\";\n";
    for call in [
        "getCurrentWindow().setTitle(x);",
        "getCurrentWindow()\n  .setTitle(x)\n  .catch(log);",
        "const win = getCurrentWindow();\nawait win.setTitle(x);",
        "const win: Window = getCurrentWindow();\nwin\n  .setTitle(x);",
    ] {
        let apis = used_apis(&format!("{window_import}{call}"));
        assert!(apis.contains("api/window#setTitle"), "missed in: {call}");
    }
}
