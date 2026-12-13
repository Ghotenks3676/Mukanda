use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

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

fn sanitize_segment(raw: &str) -> String {
    raw.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' {
                c
            } else {
                '_'
            }
        })
        .collect()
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
    Ok(HostInfo {
        platform: std::env::consts::OS.to_string(),
        workspace_root: ws.to_string_lossy().to_string(),
        dotnet_version: detect_cli_version("dotnet", &["--version"]),
        python_version: detect_cli_version("python", &["--version"]),
    })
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
        let mut proj_json: Option<serde_json::Value> = None;
        let mut files = Vec::new();
        if let Ok(inner) = fs::read_dir(&path) {
            for f in inner.flatten() {
                let fp = f.path();
                if let Some(name) = fp.file_name().and_then(|s| s.to_str()) {
                    if name.ends_with(".mukproj") {
                        if let Ok(raw) = fs::read_to_string(&fp) {
                            proj_json = serde_json::from_str(&raw).ok();
                        }
                    } else if name.ends_with(".muk") {
                        if let Ok(content) = fs::read_to_string(&fp) {
                            files.push(MukCodeFile {
                                path: name.to_string(),
                                name: name.to_string(),
                                content,
                                updated_at: String::new(),
                            });
                        }
                    }
                }
            }
        }
        if let Some(project) = proj_json {
            if !files.is_empty() {
                bundles.push(ProjectBundle { project, files });
            }
        }
    }
    Ok(bundles)
}

#[tauri::command]
fn save_project(app: AppHandle, bundle: ProjectBundle) -> Result<(), String> {
    let root = workspace_dir(&app)?;
    let proj_id = bundle
        .project
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or("projecto");
    let proj_name = bundle
        .project
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or(proj_id);

    let folder = root.join(sanitize_segment(proj_id));
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;

    let proj_file = format!("{}.mukproj", sanitize_segment(proj_name));
    let keep_files: std::collections::HashSet<String> = bundle
        .files
        .iter()
        .map(|f| sanitize_segment(&f.name))
        .collect();

    if let Ok(existing) = fs::read_dir(&folder) {
        for item in existing.flatten() {
            let p = item.path();
            if let Some(fname) = p.file_name().and_then(|s| s.to_str()) {
                if fname.ends_with(".mukproj") && fname != proj_file {
                    let _ = fs::remove_file(&p);
                }
                if fname.ends_with(".muk") && !keep_files.contains(fname) {
                    let _ = fs::remove_file(&p);
                }
            }
        }
    }

    let serialized_proj = serde_json::to_string_pretty(&bundle.project).map_err(|e| e.to_string())?;
    fs::write(folder.join(proj_file), serialized_proj).map_err(|e| e.to_string())?;

    for f in &bundle.files {
        let safe_name = Path::new(&f.name)
            .file_name()
            .and_then(|s| s.to_str())
            .map(sanitize_segment)
            .unwrap_or_else(|| "ficheiro.muk".to_string());
        fs::write(folder.join(safe_name), &f.content).map_err(|e| e.to_string())?;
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
    let csproj = r#"<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>disable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>"#;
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
                "Compilação C# concluída com sucesso (.NET SDK).\n{}",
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
        message: "Validação com .NET SDK disponível apenas na versão Windows.".to_string(),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_host_info,
            list_projects,
            save_project,
            delete_project,
            save_exported_file,
            verify_csharp_code
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar a aplicação Kisonéku IDE");
}
