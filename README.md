<div align="center">

# Kisonéku IDE — Projecto Múkanda

**Ambiente de desenvolvimento multiplataforma para programar em línguas nacionais angolanas**  
*(Kimbundu e variantes linguísticas)* com suporte real para **Python**, **C#**, **VisuAlg** e **Portugol Studio**.

[![Build Windows](https://github.com/Ghotenks3676/Mukanda/actions/workflows/build-windows.yml/badge.svg)](https://github.com/Ghotenks3676/Mukanda/actions/workflows/build-windows.yml)
[![Build Android](https://github.com/Ghotenks3676/Mukanda/actions/workflows/build-android.yml/badge.svg)](https://github.com/Ghotenks3676/Mukanda/actions/workflows/build-android.yml)
[![Release](https://github.com/Ghotenks3676/Mukanda/actions/workflows/release.yml/badge.svg)](https://github.com/Ghotenks3676/Mukanda/releases)
![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB?logo=tauri&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)

[Descarregar Releases](https://github.com/Ghotenks3676/Mukanda/releases) · [Funcionalidades](#funcionalidades) · [Instalação](#instalação) · [Desenvolvimento](#desenvolvimento-local)

</div>

---

## Sobre o Projecto

A **Kisonéku IDE** faz parte do **Projecto Múkanda**, uma iniciativa educativa e tecnológica criada para aproximar a programação das línguas nacionais angolanas.

Em vez de apenas traduzir botões da interface, a IDE adapta **gramática, palavras-chave, realce de sintaxe, autocompletar, validação semântica, execução passo a passo e exportação** ao par seleccionado:

- **Linguagem de programação alvo:** `Python` · `C#` · `VisuAlg` · `Portugol Studio`
- **Língua nacional e variante:** `Kimbundu (Luanda)` · `Kimbundu (Clássica)` · extensível para novas línguas e variantes

> A selecção é rigorosa: construções exclusivas de C# são rejeitadas quando Python está activo (e vice-versa), garantindo consistência real entre editor, consola e código exportado.

---

## Funcionalidades

| Área | O que inclui |
|---|---|
| **Editor moderno (CodeMirror 6)** | Realce de sintaxe, autocompletar contextual, pontos de paragem (*breakpoints*), numeração de linhas, quebra automática, pesquisa/substituição e formatação automática. |
| **Ficheiros sem fricção** | Abre pastas reais do dispositivo sem poluir com `.mukproj` oculto. Ficheiros novos começam **vazios** e preservam exactamente o nome e a extensão digitada (`teste.txt` fica `teste.txt`; `teste` sem extensão funciona como ficheiro Múkanda sem adicionar `.muk`). |
| **Ícones por extensão** | Identificação visual imediata para `.muk`, Python (`.py`), C# (`.cs`), VisuAlg (`.alg`), Portugol (`.por`), `.json`, `.md`, `.txt`, `.toml`, `.yaml`, `.csv`, `.sql`, `.html`, `.css`, `.js`, `.ts`, scripts e pastas temáticas. |
| **Janelas pop-up amplas** | **Línguas & Vocabulário**, **Bibliotecas**, **Centro de Aprendizagem** e **Configurações** abrem em janelas modais espaçosas por cima do editor, sem apertar o código. |
| **Motor de execução & Depurador** | Máquina virtual Múkanda com consola interactiva (`kutanga` / entrada de dados), execução passo a passo (`F10`), entrar em função (`F11`), inspector de variáveis e pilha de chamadas. |
| **Exportação / Transpilação** | Converte programas localizados para **Python (`.py`)**, **C# (`.cs`)**, **VisuAlg (`.alg`)** e **Portugol Studio (`.por`)** preservando a lógica. |
| **Centro de Aprendizagem** | Exemplos executáveis, tutoriais guiados, exercícios práticos com progresso, dicionário de programação e explicações detalhadas de erros. |
| **Tradutor & Gestor de Léxico** | Validação de colisões de palavras-chave, criação de novas variantes dialectais/línguas nacionais e tradução bidireccional entre sintaxe localizada e convencional. |
| **Interface multiplataforma** | Temas **Escuro Moderno**, **OLED** e **Claro**, bordas arredondadas, layout adaptativo para **Windows** e **Android** (com barra de símbolos e palavras-chave táteis). |

---

## Linguagens Suportadas

| Destino | Extensão exportada | Estilo / Paradigma | Estado |
|---|---|---|---|
| **Python** | `.py` | Tipagem dinâmica, indentação e `:` | Completo |
| **C#** | `.cs` | Estrutura .NET, tipagem explícita e `;` | Completo |
| **VisuAlg** | `.alg` | Pseudocódigo didáctico (`kuyantika` / `kuzuba`) | Completo |
| **Portugol Studio** | `.por` | Blocos com `{ }`, tipos explícitos e módulos | Completo |

### Exemplo em Kimbundu (destino Python)

```mukanda
mukanda "Saudacao"

nome = "Luanda"
kusoneka("Mwakala ni kiambote, " + nome + "!")
```

O mesmo programa pode ser validado, executado directamente na consola integrada e exportado para `.py`, `.cs`, `.alg` ou `.por`.

---

## Instalação

Aceda à página de [**Releases**](https://github.com/Ghotenks3676/Mukanda/releases) para descarregar os instaladores compilados automaticamente pelo GitHub Actions:

### Windows (10 / 11 · x64)
- **Instalador recomendado:** `Kisonéku IDE_1.0.0_x64-setup.exe` (NSIS — instalação por utilizador, sem necessidade de privilégios de administrador)
- **Pacote empresarial:** `Kisonéku IDE_1.0.0_x64_en-US.msi` (MSI)

### Android (APK)
- Descarregue o ficheiro `.apk` da última release (ou do artefacto `kisoneku-android-apk` no separador **Actions**).
- No telemóvel, permita a instalação de apps da sua fonte e abra o ficheiro `.apk`.

### Linux
> Os pacotes nativos Linux (`.deb`, `.rpm`, `.AppImage`) estão **temporariamente em pausa** enquanto o pipeline de empacotamento é finalizado. O workflow permanece disponível em `.github/workflows/build-linux.yml` para execução manual.

---

## Atalhos de Teclado

| Atalho | Acção |
|---|---|
| `F5` | Executar / Continuar programa |
| `F10` | Passo seguinte (Depuração) |
| `F11` | Entrar na função |
| `Ctrl+S` | Guardar ficheiro actual |
| `Ctrl+N` | Novo ficheiro |
| `Ctrl+O` | Abrir ficheiro |
| `Ctrl+P` / `Ctrl+K` | Pesquisa rápida de ficheiros |
| `Ctrl+Shift+P` | Paleta de comandos |
| `Ctrl+B` | Mostrar / ocultar barra lateral |
| `Ctrl+J` | Mostrar / ocultar consola e painel inferior |
| `Ctrl+,` | Abrir janela de Configurações |
| `Shift+Alt+F` | Formatar código |

---

## Arquitectura do Repositório

```text
kisoneku-ide/
├── .github/workflows/
│   ├── build-windows.yml      # CI Windows (.exe NSIS + .msi)
│   ├── build-android.yml      # CI Android (.apk / .aab)
│   ├── build-linux.yml        # CI Linux (temporariamente manual)
│   └── release.yml            # Criação automática de Release com assets em tags v*
├── apps/
│   ├── ide/                   # Interface React 19 + Vite + CodeMirror 6
│   │   ├── src/components/    # Explorador, editor, modais, aprendizagem, tradução, definições
│   │   ├── src/utils/         # Detecção de tipos de ficheiro e extensões
│   │   └── src-tauri/         # Camada nativa Tauri 2 (Rust) para Windows / Android / Linux
│   └── desktop-server/        # Servidor local opcional para modo navegador (Kisonéku.cmd)
├── packages/
│   └── mukanda-core/          # Motor Múkanda: lexer, parser, validator, VM, formatter, transpiler
└── scripts/                   # Scripts auxiliares (ícones e assinatura Android)
```

---

## Desenvolvimento Local

### Pré-requisitos
- **Node.js 22+** (necessário para os testes com `--experimental-strip-types`)
- **npm 10+**
- *(Opcional para build nativa desktop)* **Rust stable** e dependências do [Tauri 2](https://v2.tauri.app/start/prerequisites/)

### Comandos

```powershell
# Instalar dependências
npm install

# Executar testes unitários do motor @mukanda/core
npm test

# Compilar core, frontend e servidor local
npm run build

# Iniciar em modo desenvolvimento (hot reload)
npm run dev

# Iniciar servidor local de produção (http://127.0.0.1:4310)
npm start
```

---

## Publicar uma Nova Release

O workflow `.github/workflows/release.yml` compila **Windows** (`.exe` + `.msi`) e **Android** (`.apk` / `.aab`) e publica automaticamente uma **GitHub Release** com todos os instaladores anexados.

Para lançar uma versão:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Ou execute manualmente em **Actions → Publicar Release (Windows + Android) → Run workflow**.

### Secrets opcionais (Settings → Secrets and variables → Actions)

| Secret | Utilização |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Keystore `.jks` em Base64 para assinar APK/AAB de produção |
| `ANDROID_KEY_ALIAS` | Alias da chave Android |
| `ANDROID_KEYSTORE_PASSWORD` | Palavra-passe da keystore |
| `ANDROID_KEY_PASSWORD` | Palavra-passe da chave |
| `TAURI_SIGNING_PRIVATE_KEY` | Chave privada para actualizações assinadas no Windows |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Palavra-passe da chave Tauri |

---

## Contribuir

Contribuições de código, traduções, validação linguística de novas variantes angolanas (Umbundu, Kikongo, Cokwe, etc.) e testes em dispositivos são muito bem-vindas. Abra uma *Issue* ou *Pull Request* neste repositório.

---

<div align="center">
  Feito com dedicação no âmbito do <strong>Projecto Múkanda</strong> · Angola
</div>
