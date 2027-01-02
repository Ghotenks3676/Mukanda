use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Component, Path, PathBuf};
use tauri::{AppHandle, Manager};

#[cfg(desktop)]
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MukCodeFile {
    pub path: String,
    pub name: String,
    pub content: String,
    pub updated_at: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProjectBundle {
    pub project: serde_json::Value,
    pub files: Vec<MukCodeFile>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub root_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub storage_mode: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostInfo {
    pub platform: String,
    pub workspace_root: String,
    pub dotnet_version: Option<String>,
    pub python_version: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CSharpVerifyResult {
    pub ok: bool,
    pub message: String,
}

const IGNORED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "target",
    "dist",
    ".vite",
    ".gradle",
    "build",
    "__pycache__",
];

const TEXT_EXTENSIONS: &[&str] = &[
    "muk", "py", "cs", "alg", "por", "txt", "md", "json", "toml", "yaml", "yml", "xml", "csv",
    "js", "jsx", "ts", "tsx", "html", "css", "sql", "sh", "cmd", "bat", "ps1", "log", "ini", "rs",
];

fn sanitize_segment(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' || c == '.' || c == ' ' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() {
        "item".to_string()
    } else {
        trimmed.to_string()
    }
}

fn sanitize_rel_path(raw: &str) -> Result<PathBuf, String> {
    let normalized = raw.replace('\\', "/");
    let mut out = PathBuf::new();
    for comp in Path::new(&normalized).components() {
        match comp {
            Component::Normal(seg) => {
                let s = seg.to_string_lossy();
                if !s.is_empty() && s != "." && s != ".." {
                    out.push(s.as_ref());
                }
            }
            Component::ParentDir => {
                return Err("Caminho relativo inválido (não é permitido '..').".to_string());
            }
            Component::RootDir | Component::Prefix(_) => {
                return Err("Caminho relativo inválido (não é permitido caminho absoluto).".to_string());
            }
            Component::CurDir => {}
        }
    }
    if out.as_os_str().is_empty() {
        return Err("Caminho relativo vazio.".to_string());
    }
    Ok(out)
}

fn is_supported_file(name: &str) -> bool {
    if name.ends_with(".mukproj") {
        return false;
    }
    match Path::new(name).extension().and_then(|e| e.to_str()) {
        Some(ext) => TEXT_EXTENSIONS.contains(&ext.to_lowercase().as_str()),
        // Allow extensionless files (e.g. `teste`, `README`, `Makefile`) so Múkanda files without `.muk` reload properly
        None => true,
    }
}

fn workspace_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Não foi possível localizar o diretório da aplicação: {e}"))?;
    let dir = base.join("workspaces");
    fs::create_dir_all(&dir).map_err(|e| format!("Falha ao preparar pasta workspaces: {e}"))?;
    Ok(dir)
}

fn exports_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Não foi possível localizar o diretório da aplicação: {e}"))?;
    let dir = base.join("exports");
    fs::create_dir_all(&dir).map_err(|e| format!("Falha ao preparar pasta exports: {e}"))?;
    Ok(dir)
}

fn collect_entries_recursive(
    base: &Path,
    dir: &Path,
    files: &mut Vec<MukCodeFile>,
    folders: &mut Vec<String>,
    include_other_text: bool,
    max_files: usize,
) {
    if files.len() >= max_files {
        return;
    }
    let Ok(read_dir) = fs::read_dir(dir) else {
        return;
    };
    for entry in read_dir.flatten() {
        if files.len() >= max_files {
            break;
        }
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|s| s.to_str()) else {
            continue;
        };
        if path.is_dir() {
            if IGNORED_DIRS.contains(&name) {
                continue;
            }
            if let Ok(rel) = path.strip_prefix(base) {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                if !rel_str.is_empty() {
                    folders.push(rel_str);
                }
            }
            collect_entries_recursive(base, &path, files, folders, include_other_text, max_files);
        } else if path.is_file() {
            let allowed = if include_other_text {
                is_supported_file(name)
            } else {
                name.ends_with(".muk")
            };
            if !allowed {
                continue;
            }
            if let Ok(meta) = fs::metadata(&path) {
                // Skip files larger than 2 MB to keep UI snappy
                if meta.len() > 2 * 1024 * 1024 {
                    continue;
                }
            }
            if let Ok(bytes) = fs::read(&path) {
                // Skip likely binary files containing NUL bytes
                if bytes.iter().take(512).any(|b| *b == 0) {
                    continue;
                }
                if let Ok(content) = String::from_utf8(bytes) {
                    if let Ok(rel) = path.strip_prefix(base) {
                        let rel_str = rel.to_string_lossy().replace('\\', "/");
                        files.push(MukCodeFile {
                            path: rel_str,
                            name: name.to_string(),
                            content,
                            updated_at: String::new(),
                        });
                    }
                }
            }
        }
    }
}

fn find_mukproj_in_dir(dir: &Path) -> Option<serde_json::Value> {
    let entries = fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() {
            if let Some(name) = p.file_name().and_then(|s| s.to_str()) {
                if name.ends_with(".mukproj") {
                    if let Ok(raw) = fs::read_to_string(&p) {
                        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                            return Some(val);
                        }
                    }
                }
            }
        }
    }
    None
}

fn build_bundle_from_dir(dir: &Path, storage_mode: &str, include_other_text: bool) -> Result<ProjectBundle, String> {
    if !dir.exists() || !dir.is_dir() {
        return Err(format!("A pasta '{}' não existe ou não é acessível.", dir.display()));
    }
    let folder_name = dir
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Workspace")
        .to_string();
    let abs_path = dir.to_string_lossy().to_string();

    let mut files = Vec::new();
    let mut folders = Vec::new();
    collect_entries_recursive(dir, dir, &mut files, &mut folders, include_other_text, 400);
    files.sort_by(|a, b| a.path.to_lowercase().cmp(&b.path.to_lowercase()));
    folders.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));

    let mut project = find_mukproj_in_dir(dir).unwrap_or_else(|| {
        let first_entry = files
            .iter()
            .find(|f| f.name.ends_with(".muk"))
            .or_else(|| files.first())
            .map(|f| f.path.clone())
            .unwrap_or_default();
        let slug = sanitize_segment(&folder_name).replace(' ', "-").to_lowercase();
        serde_json::json!({
            "format": "mukproj",
            "version": "1.0",
            "id": format!("disk-{}", slug),
            "name": folder_name,
            "description": format!("Pasta aberta de {}", abs_path),
            "programmingLanguage": "python",
            "nationalLanguageId": "kimbundu",
            "variantId": "kimbundu-luanda",
            "entryFile": first_entry,
            "folders": [],
            "rootPath": abs_path,
            "dependencies": [],
            "settings": {
                "fontSize": 14,
                "tabSize": 2,
                "autoFormatOnSave": false,
                "showInlineHints": true
            },
            "createdAt": "",
            "updatedAt": ""
        })
    });

    if let Some(obj) = project.as_object_mut() {
        obj.insert("rootPath".to_string(), serde_json::Value::String(abs_path.clone()));
        let mut merged_folders: HashSet<String> = folders.into_iter().collect();
        if let Some(arr) = obj.get("folders").and_then(|v| v.as_array()) {
            for item in arr {
                if let Some(s) = item.as_str() {
                    if !s.is_empty() {
                        merged_folders.insert(s.to_string());
                    }
                }
            }
        }
        let mut sorted_folders: Vec<String> = merged_folders.into_iter().collect();
        sorted_folders.sort();
        obj.insert(
            "folders".to_string(),
            serde_json::Value::Array(sorted_folders.into_iter().map(serde_json::Value::String).collect()),
        );
    }

    Ok(ProjectBundle {
        project,
        files,
        root_path: Some(abs_path),
        storage_mode: Some(storage_mode.to_string()),
    })
}

#[cfg(desktop)]
fn detect_cli_version(cmd: &str, args: &[&str]) -> Option<String> {
    let out = std::process::Command::new(cmd).args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if text.is_empty() || text.contains("Microsoft Store") {
        return None;
    }
    text.lines().next().map(|l| l.trim().to_string())
}

#[cfg(not(desktop))]
fn detect_cli_version(_cmd: &str, _args: &[&str]) -> Option<String> {
    None
}

#[tauri::command]
fn get_host_info(app: AppHandle) -> Result<HostInfo, String> {
    let ws = workspace_dir(&app)?;
    let py = detect_cli_version("python3", &["--version"])
        .or_else(|| detect_cli_version("python", &["--version"]));
    Ok(HostInfo {
        platform: std::env::consts::OS.to_string(),
        workspace_root: ws.to_string_lossy().to_string(),
        dotnet_version: detect_cli_version("dotnet", &["--version"]),
        python_version: py,
    })
}

#[tauri::command]
async fn pick_folder_dialog(app: AppHandle, title: Option<String>) -> Result<Option<String>, String> {
    #[cfg(desktop)]
    {
        let picked = tauri::async_runtime::spawn_blocking(move || {
            let mut builder = app.dialog().file();
            if let Some(t) = title {
                builder = builder.set_title(t);
            }
            builder.blocking_pick_folder()
        })
        .await
        .map_err(|e| format!("Falha ao abrir selector de pasta: {e}"))?;
        return match picked {
            Some(fp) => {
                let p = fp.into_path().map_err(|e| e.to_string())?;
                Ok(Some(p.to_string_lossy().to_string()))
            }
            None => Ok(None),
        };
    }
    #[cfg(not(desktop))]
    {
        let _ = (app, title);
        Ok(None)
    }
}

#[tauri::command]
fn open_directory(path: String) -> Result<ProjectBundle, String> {
    build_bundle_from_dir(Path::new(&path), "disk", true)
}

#[tauri::command]
fn create_workspace_folder(
    parent_path: String,
    folder_name: String,
    project: serde_json::Value,
    starter_file_name: Option<String>,
    starter_content: Option<String>,
    write_manifest: Option<bool>,
) -> Result<ProjectBundle, String> {
    let safe_name = sanitize_segment(&folder_name);
    let target = Path::new(&parent_path).join(&safe_name);
    fs::create_dir_all(&target).map_err(|e| format!("Não foi possível criar a pasta: {e}"))?;

    let mut proj_val = project.clone();
    if let Some(obj) = proj_val.as_object_mut() {
        obj.insert(
            "rootPath".to_string(),
            serde_json::Value::String(target.to_string_lossy().to_string()),
        );
    }

    // Only write .mukproj inside the user's folder when explicitly requested
    if write_manifest.unwrap_or(false) {
        let proj_file = format!("{}.mukproj", safe_name);
        let serialized = serde_json::to_string_pretty(&proj_val).map_err(|e| e.to_string())?;
        fs::write(target.join(proj_file), serialized).map_err(|e| e.to_string())?;
    }

    if let (Some(fname), Some(content)) = (starter_file_name, starter_content) {
        let rel = sanitize_rel_path(&fname)?;
        let dest = target.join(rel);
        if let Some(p) = dest.parent() {
            fs::create_dir_all(p).map_err(|e| e.to_string())?;
        }
        fs::write(dest, content).map_err(|e| e.to_string())?;
    }

    build_bundle_from_dir(&target, "disk", true)
}

#[tauri::command]
fn save_directory_file(root_path: String, rel_path: String, content: String) -> Result<(), String> {
    let rel = sanitize_rel_path(&rel_path)?;
    let dest = Path::new(&root_path).join(rel);
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(dest, content).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_directory_entry(root_path: String, rel_path: String) -> Result<(), String> {
    let rel = sanitize_rel_path(&rel_path)?;
    let dest = Path::new(&root_path).join(rel);
    fs::create_dir_all(dest).map_err(|e| e.to_string())
}

#[tauri::command]
fn rename_directory_entry(root_path: String, old_rel: String, new_rel: String) -> Result<(), String> {
    let old_p = Path::new(&root_path).join(sanitize_rel_path(&old_rel)?);
    let new_p = Path::new(&root_path).join(sanitize_rel_path(&new_rel)?);
    if let Some(parent) = new_p.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(old_p, new_p).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_directory_entry(root_path: String, rel_path: String) -> Result<(), String> {
    let target = Path::new(&root_path).join(sanitize_rel_path(&rel_path)?);
    if target.is_dir() {
        fs::remove_dir_all(target).map_err(|e| e.to_string())
    } else if target.is_file() {
        fs::remove_file(target).map_err(|e| e.to_string())
    } else {
        Ok(())
    }
}

#[tauri::command]
fn list_projects(app: AppHandle) -> Result<Vec<ProjectBundle>, String> {
    let root = workspace_dir(&app)?;
    let mut bundles = Vec::new();
    let entries = fs::read_dir(&root).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        if let Ok(bundle) = build_bundle_from_dir(&path, "managed", true) {
            bundles.push(bundle);
        }
    }
    Ok(bundles)
}

#[tauri::command]
fn save_project(app: AppHandle, bundle: ProjectBundle) -> Result<(), String> {
    let folder = if let Some(ref root_path) = bundle.root_path {
        PathBuf::from(root_path)
    } else if let Some(rp) = bundle.project.get("rootPath").and_then(|v| v.as_str()) {
        if !rp.is_empty() {
            PathBuf::from(rp)
        } else {
            let root = workspace_dir(&app)?;
            let proj_id = bundle
                .project
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("projecto");
            root.join(sanitize_segment(proj_id))
        }
    } else {
        let root = workspace_dir(&app)?;
        let proj_id = bundle
            .project
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or("projecto");
        root.join(sanitize_segment(proj_id))
    };

    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;

    let proj_name = bundle
        .project
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("projecto");
    let proj_file = format!("{}.mukproj", sanitize_segment(proj_name));

    if let Ok(existing) = fs::read_dir(&folder) {
        for item in existing.flatten() {
            let p = item.path();
            if let Some(fname) = p.file_name().and_then(|s| s.to_str()) {
                if fname.ends_with(".mukproj") && fname != proj_file {
                    let _ = fs::remove_file(&p);
                }
            }
        }
    }

    if let Some(arr) = bundle.project.get("folders").and_then(|v| v.as_array()) {
        for item in arr {
            if let Some(rel_str) = item.as_str() {
                if let Ok(rel) = sanitize_rel_path(rel_str) {
                    let _ = fs::create_dir_all(folder.join(rel));
                }
            }
        }
    }

    let serialized_proj = serde_json::to_string_pretty(&bundle.project).map_err(|e| e.to_string())?;
    fs::write(folder.join(proj_file), serialized_proj).map_err(|e| e.to_string())?;

    for f in &bundle.files {
        let raw_rel = if f.path.is_empty() { &f.name } else { &f.path };
        if let Ok(rel) = sanitize_rel_path(raw_rel) {
            let dest = folder.join(rel);
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            fs::write(dest, &f.content).map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

#[tauri::command]
fn delete_project(app: AppHandle, project_id: String) -> Result<(), String> {
    let root = workspace_dir(&app)?;
    let folder = root.join(sanitize_segment(&project_id));
    if folder.exists() {
        fs::remove_dir_all(folder).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn save_exported_file(app: AppHandle, file_name: String, code: String) -> Result<String, String> {
    let dir = exports_dir(&app)?;
    let safe_name = Path::new(&file_name)
        .file_name()
        .and_then(|s| s.to_str())
        .map(sanitize_segment)
        .unwrap_or_else(|| "exportado.txt".to_string());
    let dest = dir.join(safe_name);
    fs::write(&dest, code).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().to_string())
}

#[cfg(desktop)]
#[tauri::command]
fn verify_csharp_code(code: String) -> Result<CSharpVerifyResult, String> {
    let tmp = std::env::temp_dir().join(format!("kisoneku-cs-{}", std::process::id()));
    let _ = fs::create_dir_all(&tmp);
    let dotnet_ver = detect_cli_version("dotnet", &["--version"]).unwrap_or_default();
    let major = dotnet_ver.split('.').next().unwrap_or("8");
    let tfm = match major {
        "10" => "net10.0",
        "9" => "net9.0",
        "7" => "net7.0",
        _ => "net8.0",
    };
    let csproj = format!(
        r#"<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>{tfm}</TargetFramework>
    <ImplicitUsings>disable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>"#
    );
    let _ = fs::write(tmp.join("Verify.csproj"), csproj);
    let _ = fs::write(tmp.join("Program.cs"), code);
    let output = std::process::Command::new("dotnet")
        .args(["build", "--nologo", "-v", "q"])
        .current_dir(&tmp)
        .output();
    let _ = fs::remove_dir_all(&tmp);
    match output {
        Ok(out) if out.status.success() => Ok(CSharpVerifyResult {
            ok: true,
            message: format!(
                "Compilação C# concluída com sucesso (.NET {tfm}).\n{}",
                String::from_utf8_lossy(&out.stdout).trim()
            ),
        }),
        Ok(out) => Ok(CSharpVerifyResult {
            ok: false,
            message: format!(
                "Erro na compilação C#: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ),
        }),
        Err(err) => Ok(CSharpVerifyResult {
            ok: false,
            message: format!("Não foi possível executar dotnet: {err}"),
        }),
    }
}

#[cfg(not(desktop))]
#[tauri::command]
fn verify_csharp_code(_code: String) -> Result<CSharpVerifyResult, String> {
    Ok(CSharpVerifyResult {
        ok: false,
        message: "Validação com .NET SDK disponível apenas na versão desktop.".to_string(),
    })
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

fn is_allowed_update_url(url: &str) -> bool {
    let trimmed = url.trim();
    if trimmed.contains('\r') || trimmed.contains('\n') || trimmed.contains('\0') {
        return false;
    }
    trimmed.starts_with("https://github.com/Ghotenks3676/Mukanda/releases/download/")
        || trimmed.starts_with("https://objects.githubusercontent.com/")
}

#[tauri::command]
async fn download_and_launch_update(
    url: String,
    file_name: String,
    silent: Option<bool>,
) -> Result<String, String> {
    if !is_allowed_update_url(&url) {
        return Err("Origem de actualização não autorizada.".to_string());
    }
    let safe_name = Path::new(&file_name)
        .file_name()
        .and_then(|s| s.to_str())
        .map(sanitize_segment)
        .unwrap_or_else(|| "kisoneku-update.exe".to_string());
    let lower = safe_name.to_lowercase();
    if !lower.ends_with(".exe") && !lower.ends_with(".msi") && !lower.ends_with(".apk") {
        return Err("Tipo de ficheiro de actualização inválido.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        let use_silent = silent.unwrap_or(false);
        return tauri::async_runtime::spawn_blocking(move || {
            let updates_dir = std::env::temp_dir().join("kisoneku-updates");
            fs::create_dir_all(&updates_dir)
                .map_err(|e| format!("Falha ao criar pasta temporária: {e}"))?;
            let dest = updates_dir.join(&safe_name);
            let dest_str = dest.to_string_lossy().to_string();

            let status = std::process::Command::new("curl.exe")
                .args(["-fL", "--silent", "--show-error", "-o", &dest_str, &url])
                .status()
                .map_err(|e| format!("Falha ao iniciar transferência: {e}"))?;

            if !status.success() {
                let _ = fs::remove_file(&dest);
                return Err("Não foi possível descarregar o instalador do GitHub.".to_string());
            }

            let meta = fs::metadata(&dest)
                .map_err(|e| format!("Ficheiro descarregado não encontrado: {e}"))?;
            if meta.len() < 10_000 {
                let _ = fs::remove_file(&dest);
                return Err("O instalador descarregado parece incompleto ou inválido.".to_string());
            }

            if lower.ends_with(".exe") && use_silent {
                std::process::Command::new(&dest)
                    .arg("/S")
                    .spawn()
                    .map_err(|e| format!("Falha ao iniciar o instalador: {e}"))?;
            } else {
                std::process::Command::new("cmd")
                    .args(["/C", "start", "", &dest_str])
                    .spawn()
                    .map_err(|e| format!("Falha ao abrir o instalador: {e}"))?;
            }

            Ok(dest_str)
        })
        .await
        .map_err(|e| format!("Erro na tarefa de actualização: {e}"))?;
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (safe_name, silent);
        Err("Instalação automática disponível no Windows. Descarregue o ficheiro directamente.".to_string())
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("URL inválida.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_dialog::init());

    builder
        .invoke_handler(tauri::generate_handler![
            get_host_info,
            pick_folder_dialog,
            open_directory,
            create_workspace_folder,
            save_directory_file,
            create_directory_entry,
            rename_directory_entry,
            delete_directory_entry,
            list_projects,
            save_project,
            delete_project,
            save_exported_file,
            verify_csharp_code,
            get_app_version,
            download_and_launch_update,
            open_external_url
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar a aplicação Kisonéku IDE");
}
