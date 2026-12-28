# Workflow comparison

OpenForm 0.2 is an independent, incomplete alternative to SketchUp. A corresponding command can behave differently. The acceptance criteria below describe specific test models. No percentage represents parity.

## Reference

The reference was SketchUp for Windows 25.0.571 using a new Simple Meters document. Selection modifier behavior, rectangle center selection, plane locks and line inference prompts were checked in the installed editor. A second pass checked the Camera, Draw, View and Tools menus and the 35° lens readout in the installed Simple Meters template. The [public camera guide](https://help.sketchup.com/en/sketchup/viewing-model) describes the navigation workflows. The numerical comparison uses the visible controls. The project uses original code and procedural examples. No user models were opened for the comparison. Public [shape drawing](https://help.sketchup.com/en/sketchup/drawing-basic-shapes), [Push/Pull](https://help.sketchup.com/en/sketchup/pushing-and-pulling-shapes-3d) and [COLLADA](https://help.sketchup.com/en/sketchup/importing-and-exporting-collada-files) guides inform the workflows. The automated tests run in OpenForm. They do not drive SketchUp or certify round-trip equivalence with third-party software.

| Workflow | Implemented in OpenForm | Missing or unverified |
| --- | --- | --- |
| Camera | 35° perspective default, parallel, level two-point, six orthogonal directions, Iso and other corners, custom angles, zoom window and fit, view history, eye positioning, look and walk, four-line photo calibration | Automatic scale and origin recovery, lens distortion correction, Image Igloo, precise navigation speed equivalence, collision-aware walkthroughs, lens shift and scene transitions |
| Draw and infer | Ground and face work planes, Ctrl-centered rectangles, arrow locks, vertex and midpoint snapping, circles, center, two-point and three-point arcs, sectors, freehand, rotated rectangles and regular polygons | Tangent and parallel inference, point tracking, all inference combinations, editable parametric arcs |
| Connected sketches | Coplanar edges form regions. A chord splits a flat face. Intersections preserve loose segments. | Arbitrary connected 3D topology, nested holes and merging faces by erasing edges |
| Direct modeling | Push/Pull on boxes and profile caps, planar mesh stretch, inward profile cuts, offset profiles and wall rings, flip, taper, twist, trim, split and outer shell | General edge-chain offset, bevels, sculpting, healing, repeated and multi-face operations |
| Sweeps | Selected profile follows open planar paths with miter joints and a stable up axis | Nonplanar and closed paths, arbitrary section anchoring and collision resolution |
| Selection and organization | Shift toggle, Ctrl add, Ctrl+Shift remove, arrays, layers, nested groups, isolated editing, lasso, travel toggles, linked geometry and paint | Local group coordinate frames, faded surrounding geometry, dynamic components, libraries, visibility inheritance |
| Surface appearance | Swatches, custom colors, face painting, selection dimensions, shadows, X-ray and clipping | UV editing, imported texture maps, photographic environments, sun studies, style editor |
| Documentation | Attached linear dimensions with per-label units, text leaders, extruded Latin lettering, saved views, section SVG, quantity CSV, annotated PNG | Angular and radial dimensions, editable font runs, layout sheets, animation and advanced dimension styles |
| Interchange | OpenForm JSON, OBJ, GLB, STL, static DAE import. Windows supports ASCII DXF LINE and 3DFACE, plus CIRCLE, ARC and LWPOLYLINE import. | Native SKP and DWG, IFC/BIM, complete DXF entities, scene hierarchies, round-trip material fidelity |
| Terrain | Horizontal mesh grid, smooth elevation brush and level pads | Triangulation from contours, projected outlines, local detail and edge flipping |
| Desktop | Windows x64 Rust host, model recovery, native file dialogs, solid inspection, portable and setup builds | Signed distribution, native macOS and Linux builds, extension SDK, large-scene budgets and accessibility audit |

## Acceptance examples

- Reopen a 4 by 3 by 2.5 meter block, check its volume is 30 cubic meters and undo the extrusion.
- Cut a window through a wall ring, retain the far wall, verify the volume and export a section and grouped part list.
- With Line, complete an arc using a chord. Draw a separate diagonal across a rectangle and edit the resulting triangles independently.
- Sweep a 0.4 by 0.5 meter section around a 5 plus 2 meter right angle. Expect 1.4 cubic meters and exactly two adjacent triangles per undirected edge.
- Paint one cap of an octagonal extrusion. Reopen the saved file and check that the opposite cap and side materials have not changed.
- Import a centimeter-scale COLLADA scene with repeated nested instances and compare the measured extents. Never retrieve sidecar resources from the network.
- Attach a dimension, double the width, change units, reopen, delete the host and undo. Check the label is restored.
- Inspect a tetrahedron, reverse a triangle, add an extra triangle, and check orientation and non-manifold counts separately.

See [browser workflows](../tests/browser/modeling.spec.ts), [unit tests](../tests/unit), [native mesh tests](../desktop/src/lib.rs), [DXF tests](../desktop/src/dxf.rs) and [desktop session tests](../desktop/src/main.rs).
