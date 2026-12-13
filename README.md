# Kisonéku IDE — Projecto Múkanda

IDE multiplataforma para programação em línguas nacionais angolanas (iniciando pelo **Kimbundu**), mantendo configurações independentes para a linguagem de programação alvo (**VisuAlg**, **Portugol Studio**, **Python** e **C#**) e para a língua nacional / variante linguística.

## Estrutura do Projecto

- `packages/mukanda-core` — Motor Múkanda em TypeScript: léxico e gestão de variantes, analisador léxico/sintáctico/semântico, máquina virtual com depuração passo a passo, formatador, biblioteca educativa e transpilador/exportador.
- `apps/ide` — Interface adaptativa Windows + Android (React, Vite, CodeMirror 6) com menus organizados, painéis redimensionáveis/recolhíveis, menus contextuais, explorador `.mukproj`/`.muk`, consola I/O, depurador, gestor de vocabulários e centro de aprendizagem.
- `apps/ide/src-tauri` — Camada nativa **Tauri 2** (Rust) para **Windows** (`.exe` / `.msi`) e **Android** (`.apk` / `.aab`), com persistência nativa de projectos e exportações.
- `apps/desktop-server` — Servidor local opcional para executar a IDE rapidamente no browser durante desenvolvimento ou via `Kisonéku.cmd`.
- `.github/workflows` — Compilação automatizada no GitHub Actions para Windows e Android.

## Desenvolvimento e Execução Local (Windows)

```powershell
npm install
npm test
npm run build
npm start
```

Para desenvolvimento com recarga automática:

```powershell
npm run dev
```

## Compilação Nativa com Tauri 2 e GitHub Actions

Não é necessário instalar Android Studio, Android SDK ou NDK localmente para gerar os pacotes finais. Os workflows em `.github/workflows/` automatizam tudo no GitHub Actions (com execução manual via **Actions → Run workflow** ou automática em push para `main`):

- **Windows** (`build-windows.yml`): gera instaladores `.exe` (NSIS) e `.msi` como artefactos descarregáveis.
- **Android** (`build-android.yml`): configura JDK 17, Android SDK, NDK e targets Rust (`aarch64`, `armv7`, `i686`, `x86_64`), gera `.apk` e `.aab` como artefactos descarregáveis.

### Secrets opcionais para assinatura no GitHub

Para assinar lançamentos Android de produção sem expor chaves no repositório, configure em **Settings → Secrets and variables → Actions**:

- `ANDROID_KEYSTORE_BASE64` — ficheiro `.jks` codificado em Base64
- `ANDROID_KEY_ALIAS` — alias da chave
- `ANDROID_KEYSTORE_PASSWORD` — palavra-passe da keystore
- `ANDROID_KEY_PASSWORD` — palavra-passe da chave

Para assinatura de actualizações Tauri no Windows (opcional):

- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
