# Architecture

OpenForm is a single-page TypeScript application. Vite embeds the JavaScript, CSS, font, licenses and Manifold WebAssembly into an offline HTML file. The application owns its document independently of rendered Three.js objects. Rendering uses WebGL 2 and runs on invalidation.

## Where to change things

| Module | Role |
| --- | --- |
| `src/model.ts` | Document types, validation, units, snapping and history. |
| `src/editor.ts` | Edit transactions, selected IDs, active layer, component propagation, persistence and async operation coordination. |
| `src/gestures.ts` | Pointer state, snapping, numeric overrides and tool previews. |
| `src/geometry.ts` | Profile geometry, transforms, surface and volume calculations and face stretching. |
| `src/solids.ts` | Manifold conversions, boolean operations, offset rings, taper, twist and revolve. |
| `src/view.ts` | Camera, framing, raycasting, clipping, lighting, overlays, selection and resource disposal. |
| `src/finishes.ts` | Procedural swatch textures and material settings. |
| `src/io.ts` and `src/drawings.ts` | Local file exchange, parts lists, plane intersections and section drawings. |
| `src/ui.ts`, `src/main.ts`, `src/style.css` | Inspector, commands, menus, forms, keyboard bindings and application layout. |
| `src/example.ts` | Generated Cedar House, using the same part records as user models. |

## Document conventions

A `.openform` file is a version 1 JSON object with `title`, ordered `layers`, `parts` and optional `views`. Layers have a unique name and a hidden flag. The layer name is the foreign key. Part IDs are unique positive integers within a document. The selected ID order is significant for subtraction. Group IDs select parts together. Component IDs link profile geometry, size and finish. Imported meshes and boolean results are ordinary mesh records.

World coordinates are stored in meters using Three.js Y up. The user-facing X, Y, Z fields correspond to stored x, z, y. Each part uses a base center plus local dimensions w, d, h. A quaternion `q` orients a sketch plane and `angle` in degrees rotates about the local vertical. Profile points use normalized horizontal coordinates. Triangle meshes have flat triples of local XYZ coordinates, with X and Z centered and Y measured from the bottom. Geometry generation applies dimensions, orientation and translation in that order.

Edits create a pre-change JSON snapshot. Commit propagates component changes, checks document invariants, records undo history, attempts local storage and syncs the view. A new branch clears redo. History keeps up to 60 prior snapshots with an approximate 64 MB string budget, retaining at least one entry. Mesh booleans run asynchronously and check for changed documents before replacing inputs. Manifold allocations are released in finally blocks.

## Limits and test coverage

The reader accepts up to 10,000 parts, 500 layers, 100 saved views, 1,000 points per path, 50,000 total profile vertices and 300,000 triangles per mesh. File input is capped at 65 MB. The COLLADA importer limits total triangles to 300,000 and strips external texture references. These are input limits, not performance guarantees. Snapshotting, polygon triangulation and CSG still run on the UI thread. Floating-point precision and tessellation matter for manufacturing.

Unit tests exercise validation, dimensions, transforms, volume, sections and CSV grouping. Playwright tests use the built file in a clean browser profile, a real WebGL renderer, pointer and keyboard input, and actual file downloads. They inspect saved geometry and visible measurements. Verify a new format with known dimensions in both directions before describing it as round-trip capable.

## Windows and connected sketches

The Rust Windows host serves the built HTML from an embedded asset, restricts webview navigation to the application and resolves native calls through the event loop. See [desktop build and runtime notes](../desktop/README.md). The web edition uses localStorage and browser file downloads. The desktop edition uses a single recovery file.

The topology module splits coplanar line segments at crossings and traverses directed edges to recover bounded regions. Negative boundary walks are assigned to their smallest enclosing positive region. Each profile can carry normalized `holes` loops. Triangle interior samples identify the source material. Merging splits partial edges, cancels shared spans and verifies area conservation. Dimension references move to replacement faces. `src/offset.ts` uses the same topology for insets. These become independent extrudable polygons. It does not maintain a global topology database. The path sweep uses miter planes in path coordinates. Optional faceFinishes store color overrides keyed by triangle index. New topology from a solid operation currently loses those overrides.

## Measurements and DXF

`src/dimensions.ts` handles normalized local anchors, camera projection and distance formatting. The project may store up to 2,000 dimensions. SVG markup uses numeric geometry, validated unit strings and escaped text captions. PNG export composites the SVG over a copy of the WebGL frame.

The Rust DXF reader handles units, entity boundaries and grouped faces in `desktop/src/dxf.rs`. Its [profile reader](../desktop/src/dxf/profiles.rs) decodes [lightweight polyline](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-748FC305-F3F2-4F74-825A-61F04D757A50.htm) vertices, [bulges](https://help.autodesk.com/view/ACD/2026/ENU/?guid=GUID-0741E831-599E-4CBF-91E1-8ADBCFD6556D) and [arc fields](https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-0B14D8F1-0EBA-44BF-9108-57D8CE614BC8). `src/dxf.ts` maps those planes into the editor using the [arbitrary axis algorithm](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-DXF/files/GUID-E19E5B42-0CC7-4EBA-B29F-5E1D595149EE.htm).

## Group paths

The editor stores transforms on each part in world space. An optional `parents` array runs from the outermost ancestor to the parent of the part's immediate `group`. A single group ID still works. Validation enforces one parent per group and caps depth at 32. Editing a group scopes the viewport, creation, selection and visible exports. Neither the isolation path nor the selection is serialized. See `src/groups.ts` and `tests/unit/groups.test.ts`.

## Camera and lettering

The perspective solver in `src/camera.ts` fits all transformed vertices against four frustum planes. The projection, vertical shift, lens and orbit target are part of each camera bookmark. The back and forward stacks are independent of model undo. `src/navigation.ts` handles window zoom, face alignment, eye placement, walking and looking. `src/walk.ts` tests small motion steps against chunked world-space triangles from visible model objects. A downward ray checks the nearby floor. `src/toolset.ts` defines paired tools with original glyphs and Lucide icons, and `src/windowPick.ts` tests enclosure or overlap of projected triangles and lines.

The bundled Latin glyph paths are derived from Inter under SIL OFL 1.1. The generated data in `assets/lettering.json` retains the source credit. The license is included in `THIRD_PARTY_NOTICES.txt`. To regenerate the outlines from the installed dependency, use `python scripts/lettering.py` with fonttools and brotli installed. The build reads the checked-in outlines without a Python dependency.

## Inference and construction lines

`src/inference.ts` extracts analytic profile boundaries from normalized coordinates, including holes and both caps. It caches mesh crease edges by render geometry. A ray and a pixel aperture determine nearby candidates. The solver checks world-space intersections and rejects skew lines. Dense views limit pair tests to the 24 nearest candidate segments. The active plane, clipping plane and hit depth constrain point selection. Occlusion testing near silhouettes is approximate. The locked-axis solver uses the closest points of two 3D lines and falls back to a screen translation for end-on axes.

`src/guides.ts` projects construction lines after clipping in homogeneous coordinates. Project guides are positions with an optional unit direction. The viewport keeps an independent SVG layer for guides so they have no geometry, shadow, export or zoom-extents cost. Hiding guides is a session preference.
