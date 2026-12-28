# Workflow comparison

OpenForm 0.2 is an independent, incomplete alternative to SketchUp. A corresponding command can behave differently. The acceptance criteria below describe specific test models. No percentage represents parity.

## Reference

The reference was SketchUp for Windows 25.0.571 using a new Simple Meters document. Selection modifier behavior, rectangle center selection, plane locks and line inference prompts were checked in the installed editor. A second pass checked the Camera, Draw, View and Tools menus and the 35° lens readout in the installed Simple Meters template. The [public camera guide](https://help.sketchup.com/en/sketchup/viewing-model) describes the navigation workflows. The numerical comparison uses the visible controls. The project uses original code and procedural examples. No user models were opened for the comparison. Public [shape drawing](https://help.sketchup.com/en/sketchup/drawing-basic-shapes), [Push/Pull](https://help.sketchup.com/en/sketchup/pushing-and-pulling-shapes-3d) and [COLLADA](https://help.sketchup.com/en/sketchup/importing-and-exporting-collada-files) guides inform the workflows. The [Windows reference card](https://help.sketchup.com/en/quick-reference-cards), [inference modes](https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts), [Tape Measure](https://help.sketchup.com/en/measuring-distance), [keyboard shortcuts](https://help.sketchup.com/en/default-keyboard-shortcuts) and [walkthrough guide](https://help.sketchup.com/en/sketchup/walking-through-model) inform the tool grouping and input mapping. The automated tests run in OpenForm. They do not drive SketchUp or certify round-trip equivalence with third-party software.

| Workflow | Implemented in OpenForm | Missing or unverified |
| --- | --- | --- |
| Toolbars and input | Two-column Large Tool Set, alternate labeled layout, hover shortcuts, search, Ctrl Move copies and arrays, directional selection | Customizable key bindings, floating docks, complete tool options and pointer cursors |
| Camera | 35° perspective default, parallel, level two-point, six orthogonal directions, Iso and other corners, custom angles, zoom window and fit, view history, eye positioning, look and walk with mesh collision and stair checks, vertical lens shift, four-line photo calibration | Automatic scale and origin recovery, lens distortion correction, Image Igloo, precise navigation speed equivalence, gravity, continuous collision response on curved surfaces and scene transitions |
| Draw and infer | Ground and face work planes, Ctrl-centered rectangles, arrow locks, endpoint, midpoint, edge and intersection snaps, circle centers and tangents, parallel and perpendicular tracking, direction locks, persistent construction lines and points, circles, center, two-point and three-point arcs, sectors, freehand, rotated rectangles and regular polygons | Arc-to-arc tangency, arbitrary 3D guide planes, tracking multiple references, editable parametric arcs |
| Connected sketches | Coplanar edges form regions. Lines partition multiple flat faces. Insets create holes. Shared boundaries can be erased or merged. | Arbitrary connected 3D topology, persistent shared vertices, automatic healing across groups |
| Direct modeling | Push/Pull on boxes and profile caps, planar mesh stretch, inward profile cuts, interactive profile offsets, wall rings, double-click repeat on profile caps, flip, taper, twist, trim, split and outer shell | General edge-chain offset, bevels, sculpting, healing and multi-face operations |
| Sweeps | Selected profile follows open planar paths with miter joints and a stable up axis | Nonplanar and closed paths, arbitrary section anchoring and collision resolution |
| Selection and organization | Shift toggle, Ctrl add, Ctrl+Shift remove, arrays, layers, nested groups, isolated editing, lasso, travel toggles, linked geometry and paint | Local group coordinate frames, faded surrounding geometry, dynamic components, libraries, visibility inheritance |
| Surface appearance | Swatches, custom colors, face painting, selection dimensions, shadows, X-ray and clipping | UV editing, imported texture maps, photographic environments, sun studies, style editor |
| Documentation | Attached linear dimensions with per-label units, text leaders, extruded Latin lettering, saved views, section SVG, quantity CSV, annotated PNG | Angular and radial dimensions, editable font runs, layout sheets, animation and advanced dimension styles |
| Interchange | OpenForm JSON, OBJ, GLB, STL, static DAE import. Windows supports ASCII DXF LINE and 3DFACE, plus CIRCLE, ARC and LWPOLYLINE import. | Native SKP and DWG, IFC/BIM, complete DXF entities, scene hierarchies, round-trip material fidelity |
| Terrain | Horizontal mesh grid, smooth elevation brush and level pads | Triangulation from contours, projected outlines, local detail and edge flipping |
| Desktop | Windows x64 Rust host, model recovery, native file dialogs, solid inspection, portable and setup builds | Signed distribution, native macOS and Linux builds, extension SDK, large-scene budgets and accessibility audit |

## Acceptance examples

- Use G to make a component, Ctrl with Move to copy it by 4 meters, then `/4` to get five instances at 1 meter intervals.
- Draw a 2 by 2 meter square within a 6 by 4 meter face. The regions have areas of 4 and 20 square meters. Extruding the frame 3 meters gives 60 cubic meters. Merging the two flat faces restores a single 24 square meter profile.
- Reopen a 4 by 3 by 2.5 meter block, check its volume is 30 cubic meters and undo the extrusion.
- Cut a window through a wall ring, retain the far wall, verify the volume and export a section and grouped part list.
- With Line, complete an arc using a chord. Draw a separate diagonal across a rectangle and edit the resulting triangles independently.
- Sweep a 0.4 by 0.5 meter section around a 5 plus 2 meter right angle. Expect 1.4 cubic meters and exactly two adjacent triangles per undirected edge.
- Paint one cap of an octagonal extrusion. Reopen the saved file and check that the opposite cap and side materials have not changed.
- Import a centimeter-scale COLLADA scene with repeated nested instances and compare the measured extents. Never retrieve sidecar resources from the network.
- Attach a dimension, double the width, change units, reopen, delete the host and undo. Check the label is restored.
- Inspect a tetrahedron, reverse a triangle, add an extra triangle, and check orientation and non-manifold counts separately.

See [browser workflows](../tests/browser/modeling.spec.ts), [unit tests](../tests/unit), [native mesh tests](../desktop/src/lib.rs), [DXF tests](../desktop/src/dxf.rs) and [desktop session tests](../desktop/src/main.rs).
