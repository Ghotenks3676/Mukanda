<div align="center">

<img src="apps/ide/src-tauri/icons/128x128.png" alt="Kisonéku IDE" width="84" height="84" />

# Kisonéku IDE

### Programação em línguas nacionais angolanas · **Projecto Múkanda**

Escreva, valide, depure e exporte código usando **Kimbundu** (e variantes dialectais) sobre perfis reais de **Python**, **C#**, **VisuAlg** e **Portugol Studio** — no **Windows** e no **Android**.

<br />

[![Última Release](https://img.shields.io/github/v/release/Ghotenks3676/Mukanda?label=Release&color=4c8dff&style=for-the-badge)](https://github.com/Ghotenks3676/Mukanda/releases/latest)
[![Build Windows](https://img.shields.io/github/actions/workflow/status/Ghotenks3676/Mukanda/build-windows.yml?branch=main&label=Windows&style=for-the-badge&logo=windows)](https://github.com/Ghotenks3676/Mukanda/actions/workflows/build-windows.yml)
[![Build Android](https://img.shields.io/github/actions/workflow/status/Ghotenks3676/Mukanda/build-android.yml?branch=main&label=Android&style=for-the-badge&logo=android&logoColor=white)](https://github.com/Ghotenks3676/Mukanda/actions/workflows/build-android.yml)
![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)

<br />

[**Descarregar Instaladores**](https://github.com/Ghotenks3676/Mukanda/releases/latest) ·
[**Funcionalidades**](#-funcionalidades) ·
[**Exemplo**](#-exemplo-em-kimbundu) ·
[**Atalhos**](#-atalhos-de-teclado) ·
[**Desenvolvimento**](#-desenvolvimento-local)

</div>

---

## Visão Geral

A **Kisonéku IDE** é o ambiente oficial do **Projecto Múkanda**, criado para tornar a aprendizagem e a prática de programação mais próximas da identidade linguística angolana.

Ao contrário de uma simples tradução visual da interface, o par **Linguagem de Destino + Língua Nacional** controla efectivamente:

- Palavras-chave aceites e gramática verificada
- Realce de sintaxe e autocompletar no editor
- Validação semântica e bloqueio de construções incompatíveis entre linguagens
- Execução na máquina virtual integrada e depuração passo a passo
- Exportação fiel para código convencional (`.py`, `.cs`, `.alg`, `.por`)

---

## Downloads e Instalação

Aceda sempre à [**última Release**](https://github.com/Ghotenks3676/Mukanda/releases/latest) para descarregar os binários compilados pelo GitHub Actions:

| Plataforma | Ficheiro | Notas |
|---|---|---|
| **Windows 10/11 (x64)** | `Kisoneku.IDE_*_x64-setup.exe` | **Recomendado** — instalador leve NSIS por utilizador |
| **Windows 10/11 (x64)** | `Kisoneku.IDE_*_x64_en-US.msi` | Instalador tradicional MSI |
| **Android (64-bit)** | `app-arm64-debug.apk` | **Recomendado** — maioria dos telemóveis actuais (~119 MB) |
| **Android (32-bit)** | `app-arm-debug.apk` | Dispositivos Android mais antigos (~106 MB) |
| **Linux** | `.deb` · `.rpm` · `.AppImage` | *Temporariamente em pausa* (workflow manual em `build-linux.yml`) |

> **Dica (Windows):** Se aparecer um aviso do SmartScreen por a build ainda não possuir certificado EV pago, escolha **Mais informações → Executar assim mesmo**.  
> **Dica (Android):** Permita **Instalar apps desconhecidas** para o gestor de ficheiros/browser ao abrir o `.apk`.

---

## Funcionalidades

<table>
  <tr>
    <td width="50%">
      <strong>Editor compacto e fluido</strong><br />
      CodeMirror 6 com realce, autocompletar contextual, pesquisa/substituição, quebra de linha, numeração, pontos de paragem e formatação automática — com transições suaves e relaxantes.
    </td>
    <td width="50%">
      <strong>Pastas reais sem poluição</strong><br />
      Abre directamente pastas do dispositivo (incluindo Android/Web via selector de pasta real). Não cria nem mostra <code>.mukproj</code> dentro das suas pastas.
    </td>
  </tr>
  <tr>
    <td>
      <strong>Extensão e conteúdo respeitados</strong><br />
      Ficheiros novos nascem <strong>vazios</strong> e preservam exactamente o nome digitado: <code>teste.txt</code> vira <code>teste.txt</code>; <code>teste</code> (sem extensão) actua como código Múkanda sem forçar <code>.muk</code>.
    </td>
    <td>
      <strong>Ícones por tipo de ficheiro</strong><br />
      Distintivos visuais para <code>.muk</code>, <code>.py</code>, <code>.cs</code>, <code>.alg</code>, <code>.por</code>, <code>.js</code>/<code>.ts</code>, <code>.json</code>, <code>.md</code>, <code>.txt</code>, <code>.toml</code>, <code>.yml</code>, <code>.sql</code>, <code>.csv</code>, scripts e pastas temáticas.
    </td>
  </tr>
  <tr>
    <td>
      <strong>Janelas pop-up amplas</strong><br />
      <strong>Línguas & Vocabulário</strong>, <strong>Bibliotecas</strong>, <strong>Centro de Aprendizagem</strong> e <strong>Configurações</strong> abrem em janelas espaçosas no Desktop e em <em>bottom-sheets</em> suaves no Android.
    </td>
    <td>
      <strong>Execução & Depurador integrado</strong><br />
      Consola I/O interactiva, execução passo a passo (<code>F10</code>), entrar em função (<code>F11</code>), inspector de variáveis em memória, pilha de chamadas e histórico de alterações.
    </td>
  </tr>
  <tr>
    <td>
      <strong>Educação & Tradução</strong><br />
      Exemplos executáveis, tutoriais guiados, exercícios práticos, dicionário técnico, guia de erros e tradução bidireccional entre sintaxe localizada e convencional.
    </td>
    <td>
      <strong>Temas & Responsividade</strong><br />
      Temas <strong>Escuro Moderno</strong>, <strong>OLED</strong> e <strong>Claro</strong>, layout compacto no Desktop e experiência tátil completa no Android com barra de símbolos e palavras-chave.
    </td>
  </tr>
</table>

---

## Linguagens Suportadas

| Destino | Exportação | Características principais | Estado |
|---|---|---|---|
| **Python** | `.py` | Tipagem dinâmica, indentação e `:` | Completo |
| **C#** | `.cs` | Estrutura `.NET`, tipagem explícita e `;` | Completo |
| **VisuAlg** | `.alg` | Pseudocódigo didáctico (`kuyantika` / `kuzuba`) | Completo |
| **Portugol Studio** | `.por` | Blocos com `{ }`, tipos explícitos e módulos | Completo |

### Exemplo em Kimbundu

```mukanda
mukanda "Saudacao"

nome = "Luanda"
kusoneka("Mwakala ni kiambote, " + nome + "!")
```

Execute directamente na consola integrada (`F5`) ou exporte em um clique para **Python**, **C#**, **VisuAlg** ou **Portugol Studio**.

---

## Atalhos de Teclado

| Atalho | Acção |
|---|---|
| `F5` | Executar / Continuar programa |
| `F10` | Passo seguinte (Depuração) |
| `F11` | Entrar na função |
| `Ctrl+S` | Guardar ficheiro actual |
| `Ctrl+N` | Novo ficheiro (vazio, sem forçar extensão) |
| `Ctrl+O` | Abrir ficheiro |
| `Ctrl+P` / `Ctrl+K` | Pesquisa rápida de ficheiros |
| `Ctrl+Shift+P` | Paleta de comandos |
| `Ctrl+B` | Alternar barra lateral |
| `Ctrl+J` | Alternar consola e painel inferior |
| `Ctrl+,` | Abrir Configurações |
| `Shift+Alt+F` | Formatar código |
| `Esc` | Fechar janela pop-up / diálogo |

---

## Arquitectura

```text
kisoneku-ide/
├── .github/workflows/
│   ├── build-windows.yml      # Compilação contínua Windows (.exe NSIS + .msi)
│   ├── build-android.yml      # Compilação contínua Android (APK por ABI / AAB)
│   ├── build-linux.yml        # Compilação Linux (temporariamente manual)
│   └── release.yml            # Publicação automática de GitHub Release em tags v*
├── apps/
│   ├── ide/                   # Frontend React 19 + Vite + CodeMirror 6
│   │   ├── src/components/    # Explorador, editor, pop-ups, aprendizagem, tradução, definições
│   │   ├── src/utils/         # Identificação de tipos de ficheiro e extensões
│   │   └── src-tauri/         # Camada nativa Tauri 2 (Rust) para Windows e Android
│   └── desktop-server/        # Servidor local opcional (Kisonéku.cmd)
├── packages/
│   └── mukanda-core/          # Motor Múkanda: lexer, parser, validator, VM, formatter, transpiler
└── scripts/                   # Ícones e configuração de assinatura Android
```

---

## Desenvolvimento Local

**Pré-requisitos:** Node.js **22+**, npm **10+** *(e Rust stable apenas se for compilar via Tauri 2)*.

```powershell
npm install      # Instalar dependências do monorepo
npm test         # Correr os 21 testes do motor @mukanda/core
npm run build    # Compilar core, frontend e servidor local
npm run dev      # Iniciar em modo desenvolvimento (hot reload)
npm start        # Servir build local em http://127.0.0.1:4310
```

---

## Como Lançar uma Nova Release

Criar e enviar uma tag `v*` dispara automaticamente o workflow **`release.yml`**, que compila os instaladores **Windows** e **Android** e cria uma **GitHub Release** estilizada com todos os assets:

```bash
git tag v1.0.1
git push origin v1.0.1
```

Também pode lançar manualmente em **Actions → Publicar Release (Windows + Android) → Run workflow**.

<details>
<summary><strong>Secrets opcionais para assinatura de produção</strong></summary>

Configure em **Settings → Secrets and variables → Actions**:

| Secret | Finalidade |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Keystore `.jks` em Base64 para APK/AAB assinado |
| `ANDROID_KEY_ALIAS` | Alias da chave Android |
| `ANDROID_KEYSTORE_PASSWORD` | Palavra-passe da keystore |
| `ANDROID_KEY_PASSWORD` | Palavra-passe da chave |
| `TAURI_SIGNING_PRIVATE_KEY` | Chave privada para actualizações assinadas no Windows |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Palavra-passe da chave Tauri |

</details>

---

## Contribuir

Toda a ajuda é bem-vinda: código, design, validação linguística do Kimbundu ou adição de novas línguas angolanas (**Umbundu**, **Kikongo**, **Cokwe**, **Oshikwanyama**, etc.).  
Abra uma [**Issue**](https://github.com/Ghotenks3676/Mukanda/issues) ou envie um **Pull Request**.

---

<div align="center">
  <strong>Projecto Múkanda</strong> · Feito para promover a programação nas línguas nacionais de Angola
</div>
