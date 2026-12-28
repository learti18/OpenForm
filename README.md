# OpenForm

OpenForm is a free 3D modeler for Windows and the web. Its Rust desktop application embeds an offline TypeScript, Three.js and Manifold editor. Sketch a face, extrude it, cut openings and export solids or measured sections. This is an independent open-source project. It contains no SketchUp program code, artwork, file readers or SDK.

![OpenForm showing the editable Cedar House example](docs/editor.png)

## Use the editor

For Windows x64, use the portable ZIP or the per-user installer from [Windows builds](https://github.com/learti18/OpenForm/actions/workflows/windows.yml). The portable build runs as `OpenForm.exe` after extraction. It uses the Microsoft Edge WebView2 runtime and WebGL 2. Binaries are unsigned. The installer adds a Start menu shortcut and registers OpenForm as an option for opening `.openform` documents.

For the browser version, open `index.html` from its extracted folder in a desktop browser with WebGL 2 enabled. There is no account, subscription, installer or runtime server. The font, icons, textures and geometry kernel are bundled or generated locally. Chrome on Windows is the tested desktop environment.

Use **File → New model** for a blank document. Press **R**, pick a point, type `4,3` and press Enter. Press **P**, click the face and enter `2.5`. Press **Shift+Z** to frame it. Save an editable copy with **Ctrl+S**.

The two-column Large Tool Set puts 40 commands beside the model. Use **View → Toolbars** to switch to labeled tools. Try **F** to offset a face, **G** to make a component or **Shift+S** to search. Use **Ctrl** during a move to copy. Type `x3` to repeat the copy or `/4` to divide the distance.

The camera starts in perspective with a 35° vertical field of view. Try **Camera → Two-Point Perspective** for architecture or choose **Parallel Projection** and **Standard Views → Iso** for a technical view. **Draw** and **Tools** expose the sketch, editing, annotation and terrain commands. See the [Camera menu](docs/camera.png) and [Tools menu](docs/tool-menu.png).

![Level architectural view with adjustable lens shift](docs/two-point.png)

Use **T** for construction lines, points and distance. Tap **Ctrl** to cycle modes. Start **Line** and hover over an edge for parallel or perpendicular alignment. Hold **Shift** to keep that direction, or use **Alt** to cycle inference modes. [See construction guides and alignment in perspective](docs/guides.png).

Read the [modeling guide](docs/guide.md) for a room-and-window exercise, shortcuts, units, drawing exports and file behavior.

## Try an assembly

Open [Alder.openform](examples/Alder.openform) with **File → Open or import**. Double-click the case and then the open drawer to edit just that drawer. Use **Esc** twice to return to the whole model. The three labels measure the width, case height and depth. The sample is a modeling exercise. It omits joinery and runners.

![Alder Sideboard with attached dimensions](docs/alder.png)

## Build from source

Install Node.js 22.13 or later in the 22.x line and npm. In the project folder, run

```sh
npm ci
npm run dev
```

Use the local URL printed by Vite. To create an offline file, run `npm run build` and open `dist/index.html`. The build regenerates license notices from the locked packages. Source work does not require a SketchUp installation.

For a Windows desktop build, install the Rust MSVC toolchain (1.93 or newer), Visual Studio C++ build tools and the Windows SDK. Build the editor first. From the repository root, run

```powershell
npm run build
cargo test --locked --release --manifest-path desktop/Cargo.toml
cargo build --locked --release --manifest-path desktop/Cargo.toml
.\desktop\target\release\openform.exe
```

The executable embeds the complete editor and needs no development server. Run `./scripts/package-windows.ps1` with PowerShell 7 to bundle notices and produce a portable ZIP. Inno Setup 6 enables the installer.

## What works in 0.2

- Draw on the ground or a face. Create rectangles, circular profiles, arcs, polylines, regular and freeform polygons, numeric boxes and cylinders. Snap to a grid, endpoints and midpoints.
- Extrude, resize, move, rotate, scale and repeat parts. Create wall rings, tapered or twisted solids, revolved shapes and profile sweeps along open paths. Stitch coplanar lines into faces or split a flat face with a chord. Combine solids with union, subtraction or intersection.
- Attach dimensions that follow part edits, enter fractional inches and export labeled PNG images. Inspect area and volume. Paint individual faces or whole parts, use layers and isolate nested groups, create linked instances and save camera views.
- Work in perspective or parallel projection with orbit, pan, fit, axis-aligned views, section clipping, shadows and X-ray display.
- Save editable JSON documents, import GLB, COLLADA, OBJ and STL, and export OBJ, STL, GLB, PNG, section SVG and parts CSV. Undo and redo are session-local.
- Windows adds native file dialogs, atomic writes, a recovery file, Rust solid inspection and partial ASCII DXF import and export.

## Current limits

This release is for small and medium desktop modeling projects. Test your actual work before adopting it. Models are made of independent parts. Automatic splitting is limited to coplanar flat sketches. Groups are single-level selection sets. Face painting is preserved on matching topology but replacement meshes do not retain face assignments. Mesh face stretching is conservative and cannot resolve arbitrary topology changes. There is no general constraint solver, shared editing, native SKP or DWG support, extension API, full drawing-sheet system or signed installer.

Large triangle meshes and boolean operations can block the main thread. The document reader caps layer and part counts, mesh triangles, profile complexity and file size. Browser autosave can hit storage limits well before those caps. Save files regularly. Verify export units and mesh quality before fabrication.

See the [roadmap](ROADMAP.md), [contribution guide](CONTRIBUTING.md) and [architecture notes](docs/architecture.md). See the [workflow comparison](docs/parity.md). The repository includes GitHub-compatible issue templates, a pull request template and CI for testing and offline builds.

## License

Original code, documentation and the procedural example are available under the [MIT license](LICENSE). See [dependency notices](THIRD_PARTY_NOTICES.txt) for the redistribution terms of the embedded libraries and font. The built editor includes these notices under Help → About OpenForm.
