# OpenForm for Windows

OpenForm uses a Rust event loop and window with Tao and Wry, the installed Edge WebView2 runtime and an embedded offline viewport. The Rust code manages operating system dialogs, atomic saves, document recovery, mesh incidence checks and DXF exchange. Interactive rendering, pointer handling and most constructive geometry are still in TypeScript and WebAssembly. A Rust-only renderer is not part of this release.

## Build

Use the repository root as the working directory. Install Visual Studio C++ build tools, a Windows SDK with rc.exe, Node 22.13+, npm and Rust MSVC 1.93+. The following examples choose the side-by-side 1.93.0 toolchain. Omit `+1.93.0` if your default meets the requirements.

```powershell
npm ci
npm run build
cargo +1.93.0 test --release --locked --manifest-path desktop/Cargo.toml
cargo +1.93.0 build --release --locked --manifest-path desktop/Cargo.toml
.\desktop\target\release\openform.exe
```

The executable reads the compiled HTML at build time. Rebuild the web project first after changing the editor. The native executable needs no Node or Rust installation at runtime.

## Runtime verification

Run `OpenForm.exe --smoke-test` in a separate process and wait for its exit code. It starts a hidden instance with an isolated profile. After WebGL initializes, the editor sends the example base mesh to Rust, checks the returned triangle count, writes and rereads recovery data and parses a line and a circle through the DXF bridge. A zero exit indicates completion. Failure to finish within 45 seconds returns 3. This test does not choose files in interactive OS dialogs.

The installer is per-user. It adds a Start menu shortcut and an Open With entry under the current user for `.openform`. It does not change the handler for any other model format. Windows binaries are unsigned.

## Working files

The native runtime stores WebView data and one recovery document under `%LOCALAPPDATA%\OpenForm`. Multiple instances share that recovery location. Save separate projects explicitly before switching. The native side remembers a destination only after an explicit save. A new project, history navigation or a changed file modification time requires another destination choice. Web content cannot request a write to an arbitrary file path.

The CI packaging task generates a portable ZIP and a per-user installer including dependency notices. To reproduce this with PowerShell 7 and Inno Setup 6, build the release and run `./scripts/package-windows.ps1`. The application icon is derived from the header artwork using `node scripts/icon.mjs` with Playwright Chromium available.
