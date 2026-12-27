# OpenForm

A free, local 3D modeling editor built in TypeScript with Three.js and Manifold. Sketch a face, extrude it, cut openings and export solids or measured sections. This is an independent open-source project. It contains no SketchUp program code, artwork, file readers or SDK.

![OpenForm showing the editable Cedar House example](docs/editor.png)

## Use the editor

If you have the offline build, open `index.html` from its extracted folder in a desktop browser with WebGL 2 enabled. There is no account, subscription, installer or runtime server. The font, icons, textures and geometry kernel are bundled or generated locally. Chrome on Windows is the tested desktop environment.

Use **File → New model** for a blank document. Press **R**, pick a point, type `4,3` and press Enter. Press **P**, click the face and enter `2.5`. Press **F** to frame it. Save an editable copy with **Ctrl+S**.

Read the [modeling guide](docs/guide.md) for a room-and-window exercise, shortcuts, units, drawing exports and file behavior.

## Build from source

Install Node.js 22.13 or later in the 22.x line and npm. In the project folder, run

```sh
npm ci
npm run dev
```

Use the local URL printed by Vite. To create an offline file, run `npm run build` and open `dist/index.html`. The build regenerates license notices from the locked packages. Source work does not require a SketchUp installation.

## What works in 0.1

- Draw on the ground or a face. Create rectangles, circular profiles, polylines, closed polygons, numeric boxes and cylinders. Snap to a grid, endpoints and midpoints.
- Extrude, resize, move, rotate, scale and repeat parts. Create wall rings, tapered or twisted solids, and revolved shapes. Combine solids with union, subtraction or intersection.
- Inspect dimensions, area and volume. Assign finishes, use layers and selection groups, create linked instances and save camera views.
- Work in perspective or parallel projection with orbit, pan, fit, axis-aligned views, section clipping, shadows and X-ray display.
- Save editable JSON documents, import COLLADA, OBJ and STL, and export OBJ, STL, GLB, PNG, section SVG and parts CSV. Undo and redo are session-local.

## Current limits

This release is for small and medium desktop modeling projects. Test your actual work before adopting it. Models are made of independent parts. A line drawn across a solid does not automatically split its faces. Groups are single-level selection sets. Materials apply to a part. Mesh face stretching is conservative and cannot resolve arbitrary topology changes. There is no general constraint solver, shared editing, native SKP or DWG support, extension API, full drawing-sheet system or native desktop installer.

Large triangle meshes and boolean operations can block the main thread. The document reader caps layer and part counts, mesh triangles, profile complexity and file size. Browser autosave can hit storage limits well before those caps. Save files regularly. Verify export units and mesh quality before fabrication.

See the [roadmap](ROADMAP.md), [contribution guide](CONTRIBUTING.md) and [architecture notes](docs/architecture.md). The repository includes GitHub-compatible issue templates, a pull request template and CI for testing and offline builds.

## License

Original code, documentation and the procedural example are available under the [MIT license](LICENSE). See [dependency notices](THIRD_PARTY_NOTICES.txt) for the redistribution terms of the embedded libraries and font. The built editor includes these notices under Help → About OpenForm.
