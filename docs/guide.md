# OpenForm 0.2 user guide

## Start and save

On Windows, extract the portable ZIP and launch `OpenForm.exe`. Alternatively, use the unsigned per-user installer. Windows requires the Microsoft Edge WebView2 runtime and WebGL 2. OpenForm runs independently of SketchUp.

In the web edition, open the built `index.html` with a desktop browser that supports WebGL 2. No server, login, extension or internet connection is needed after building. The first launch displays Cedar House. Click objects to inspect how it was made. Expand folders in **Layers** to select individual parts. The eye hides a layer. **File → New model** clears the workspace after confirmation. **File → Load Cedar House** brings back the original example.

Click the title to rename the document. Save with **Ctrl+S**. On Windows, choose a destination the first time. Save again to update the same file. **Ctrl+Shift+S** chooses a different file. After an undo, redo or project switch, OpenForm asks for the destination again. A recovery copy is stored in `%LOCALAPPDATA%\OpenForm\recovery.openform`. The web version downloads an editable `.openform` file. **File → Open or import** restores that file or adds a GLB, DAE, STL or OBJ. Save before opening a different project. In the web edition the last workspace is stored in this browser when local storage is available. Storage quotas, private browsing, moving the HTML file or clearing browser data can remove access to this copy. Always keep an explicit file for important work. History lasts for the current session.

## Explore a nested assembly

Open `Alder.openform` from the portable folder or the repository's `examples` directory. The 113-part sideboard has a case, two slatted doors, three drawers and a frame. With Select active, double-click the assembly and then the top drawer. Press **F** to frame it. Pick its front, choose **Edit → Make unique**, and change the finish. Return to **Model** and press **F** again to compare the three drawer fronts. Undo the color and the unlink operation separately.

The dimensions are the 1,800 mm width, 460 mm case depth and 580 mm case height above the legs. The open drawer extends beyond the case. This exercise omits runners and joinery.

## Make a room with a window

1. Create a new model. Choose **Tools → Box by dimensions**. Enter `5 m, 4 m, 3 m` and leave the base center at `0, 0, 0`. Press **Create**.
2. With the box selected, choose **Tools → Profile tools → Offset walls**. Enter `200 mm` thickness and `3 m` height. You now have a hollow perimeter with a 4.6 m by 3.6 m interior.
3. Click the front face of the view cube or choose **Camera → Standard Views → Front**. Press **C** and click near the wall center. Type `600mm` and press Enter. A circular profile appears on the wall.
4. Press **P**. Click inside the circle, enter `-250mm` and press Enter. This cuts through the near wall. Orbit to inspect the opening. A positive dimension builds an outward projection as a separate part.
5. Click **View → Camera views → Home**. Press Space, then click the wall and a material. Use **Export → Section drawing** at Z = 1.5 m to get an SVG floor plan. The drawing contains the geometry crossing the plane, drawn at 1:100 when printed at its natural size.
6. Press **Ctrl+S** to keep the editable model. Use GLB for sharing the appearance, or STL for a mesh in millimeters.

![A 5 m by 4 m wall ring with a circular opening](room.png)

## Set the view

**Camera → Standard Views** offers the six principal directions, Iso, three more upper corners and a low perspective angle. To make a drawing with equal scales on all three axes, select **Parallel Projection**, then **Iso**. For a building elevation, select Parallel and Front. In Perspective, **Field of View** changes the vertical lens angle between 5° and 120°. **Camera Angle** sets azimuth and elevation directly.

**Two-Point Perspective** keeps the verticals parallel. It levels the lens and fits the model. Orbit around the vertical axis or pan to compose the image. Choose Perspective to unlock pitch. Selecting a standard direction while in two-point mode returns to Perspective.

Use **Shift+Z** to drag a zoom rectangle, **F** to fit, and **Alt+Left** or **Alt+Right** to step through camera history. **Align View to Face** looks along the picked normal and fits the part. **Position Camera** asks for eye height above the point you click. Drag to look around. **Walk** uses W, A, S, D or arrows to move and Q or E for height. There is no collision detection. Press Escape to return to selection. **View → Saved views** stores the lens and projection with the camera.

### Match a photograph

Choose **Camera → Match New Photo** and pick a local JPEG, PNG or WebP. Use a centered lens and an image with a level horizon. Tilt up or down is fine. Choose two edges that run parallel along the same wall in real life. Click both ends of each edge. Repeat for the wall perpendicular to the first. Use long edges such as roof and foundation lines. The first pair is the model's X direction. Press **Match** and use Pan and Zoom to align the model's origin and scale.

**Edit Matched Photo** lets you undo marked points. **Zoom to Photo** fits the original direction again. **Remove Photo** restores the grid and axes. The photo is a temporary underlay. It is omitted from project files, camera bookmarks and PNG exports. A changed viewport aspect ratio can require recalibration. Lens distortion, camera roll and cropped images can lead to an incorrect match.

## Draw and edit

| Command | How to use it |
| --- | --- |
| Space | Select. Shift-click toggles. Ctrl-click adds. Ctrl+Shift-click removes. Drag a window around object centers. Alt-click picks a single group member. |
| R | Rectangle. Tap Ctrl to switch between corner and center starts. Click the start, then the opposite corner, or type signed width and depth separated by a comma. |
| C | Circle. Pick the center, then set a radius. Circles use 64 sides. |
| L | Line. Click consecutive points. Hold Shift to constrain a segment. Return to the first point to close a face. Enter finishes an open polyline. Typed pairs are relative to the first point. |
| A | Arc. Click two endpoints and a bulge, or type a chord and then a signed bulge. |
| G | Regular polygon. Pick a center and type `2m,8` for an octagon with a 2 m radius. |
| Ctrl+K | Find a tool or command. Use the up and down arrows, then Enter. |
| P | Push/Pull. Click or drag a face along its normal. Enter a signed distance. Inward pulls on fresh profiles can remove material. |
| M | Move. Drag horizontally or hold Shift to lift. For an exact translation, pick a part and enter X, Y, Z offsets, e.g. `0, 0, 40cm`. |
| Q | Rotate in plan. Drag left or right or enter degrees. Use **Tools → Rotate around axis** to tilt a part or selection. |
| S | Uniform scale. Pick a part and enter a positive factor. Use Properties to change one dimension. |
| B | Paint. Select a swatch and click a face. Shift-click paints the entire part. In Select mode a swatch applies immediately to the selection. Alt-click with Paint to sample a finish. |
| E | Erase an object. Undo with Ctrl+Z. |
| T | Measure between two points. The ruler in **Properties** shows live world-aligned selection dimensions. |
| O, H, Z | Orbit, pan and zoom. Middle-drag orbits, right-drag pans and the wheel zooms. |
| F | Fit the model. **View → Fit selection** isolates framing around selected parts. |
| Escape | Cancel a gesture and return to Select. |
| Ctrl+A, Ctrl+D, Delete | Select visible parts, duplicate or remove selection. |
| Ctrl+G, Ctrl+Shift+G | Create a nested group or remove one level of grouping. |
| Ctrl+Z, Ctrl+Y | Undo or redo. |
| ? | Show keyboard shortcuts. |

The ground uses X and Y, with Z for height. The base center anchors each part. Drawing on a surface uses its local axes. In a blank front or side view, the origin plane faces the camera. The magnet toggles snapping. Change the step in the status bar or choose **Off**. Watch for endpoint and midpoint indicators.

Lengths default to meters. Examples include `1.2`, `1200 mm`, `120 cm`, `4 ft`, `48 in`, `4'` and `48"`. Use a decimal point, one unit per value, and commas between dimensions. The display rounds to 0.00001 m. For precise starts, use the numeric box or cylinder dialog. Position can also be set after creation in **Properties**.

### Menu tools

- **Draw** includes freehand strokes, rotated rectangles, circular sectors and three arc methods. For a rotated rectangle, define an edge then set its perpendicular width. A center arc or pie takes a center, a starting radius and a sweep in degrees. Use the three-point arc for start, through and end points.
- **Tools → Lasso** selects the object centers you enclose. **Tag** assigns a clicked object to the active drawing layer. **Axes** sets a new horizontal plane, origin and grid rotation. Enter inspection coordinates in world space.
- **Offset** adds a profile above the current box, circle or polygon. Enter a negative distance for an inset. **Flip** mirrors selected parts about the selection center. It makes components unique and clears per-face overrides on primitives. **Solid tools** include Trim, Split and Outer Shell. Split expects two overlapping parts with volume remaining on each side.
- **Protractor** measures an angle on the current plane. **Text** attaches a label to a clicked point. Click its label to edit text and offsets. **3D Text** creates a mesh using the bundled Latin outlines. Recreate the mesh to change its wording.
- **Set travel** gives each selected part an independent offset. Use **Interact** to toggle a part between its two positions. To remove travel, set all three values to zero.
- **Sandbox → From scratch** builds an open terrain mesh. Sculpt raises a smooth patch around a picked point. Hold Shift to lower it. Stamp makes a level pad with a blended edge. The surface has no enclosed volume.

### Attached dimensions

Press **D**. Pick two points on a part and click a third time to place the dimension line. Use endpoint snapping for exact corners. The number is the true three-dimensional distance. The label offset stays in screen pixels when zooming. Click the label to change units or the signed offset. Use the Eraser on a label to remove it. **View → Toggle dimension labels** hides the annotations for a clean image.

A point on a part follows its local dimensions and orientation. Empty space creates a fixed world point. Hiding the host layer hides its labels. Deleting a host removes attached measurements. Undo restores them. Check dimensions again after a topology change since attachments use local coordinates and do not track individual mesh vertices.

Length fields also accept architectural input such as `6' 2 1/2"`, `1-1/2in` or `3/4"`. Unmarked decimal lengths use meters. Feet-and-inches labels round to the nearest sixteenth of an inch.

### Axis constraints and sketch faces

Right, Left and Up lock X, Y and Z respectively. Down releases the lock. For rectangles, circles and polygons the chosen axis is the normal to the drawing plane. For Line and Move it is the direction. Type one distance for a constrained line. The tool also accepts X, Y pairs from the first sketch point.

To create a face from separate segments, end each line with Enter. Meeting endpoints on one sketch plane close a region. A chord across a flat rectangle can split it into two profiles. For explicit joining, select coplanar lines and use **Tools → Create faces from edges**. Nested holes and arbitrary intersecting solid surfaces need solid operations.

To make trim, draw a rectangular section and a separate open polyline, then select both and choose **Tools → Profile tools → Follow path**. The section is centered on the path. Corners use miter joints. Both inputs are replaced, so duplicate source geometry first if needed.

On Windows, select one solid and use **Tools → Inspect solid**. Check boundary edges, inconsistent winding, non-manifold edges and degenerate triangles. Clean edge counts do not rule out self-intersection.

## Work with assemblies

Select parts and press **Ctrl+G**. Group that assembly with another part to nest it. With Select active, double-click a group or choose **Edit → Edit selected group** to isolate the next level. The path at the top left shows where you are. New parts enter this group. **Esc** in Select returns one level and the **Model** button returns to the root. Undo and redo return to the root.

While editing a group, geometry exports and the parts list cover only its visible members. Saving the project preserves the whole document. A duplicate gets fresh group IDs below the current level. Measurements whose two hosts are copied follow the new parts. Hidden parts retain their place in the hierarchy when grouping and ungrouping. Show their layers before moving or copying a complete assembly since those commands operate on visible selections.

- Expand a layer and choose **Draw here** to set the destination. Assign selected objects to a layer from Properties. Removing a layer transfers its contents to the first remaining layer.
- Select parts in the desired order. Choose **Tools → Solid tools**. Union combines them. Subtract uses the first object as the target. Intersection retains the common volume. Use closed solids and check the result before exporting. These operations replace their inputs with a mesh and retain the first finish.
- **Edit → Create linked copy** shares dimensions, profile geometry and finish. Positions and rotations stay independent. **Make unique** detaches a copy. **Edit → Linear array** creates repeated copies at the specified step. Ordinary copies of already linked parts keep their link.
- **Tools → Profile tools** accepts rectangles, circles or closed polygons, including the base profiles of extrusions. Offset walls produces a hollow perimeter. Taper and twist sweeps a scaled and rotated profile. Revolve interprets width as radial extent and depth as axial height.
- **View → Saved views** stores the current camera and layer visibility in the project. Use an existing view name to update it. **View → Section plane** clips the viewport. Choose **Off** to restore it. Section SVG has its own plane controls.

## Bring over a SketchUp model

In SketchUp for desktop, use **File → Export → 3D Model** and select COLLADA (`.dae`). Triangulate faces and keep component hierarchy if those options are available. Leave two-sided face export and texture maps off. For large models, export a selection first. See the [official COLLADA export guide](https://help.sketchup.com/en/sketchup/importing-and-exporting-collada-files).

Start a blank document in OpenForm and choose **File → Open or import**. Choose the DAE. The importer uses the scene's units and transforms, including nested instances, and turns meshes into independent editable objects. Check a known dimension after import. Native SketchUp components, constraints, textures, scenes and per-face styling do not survive the conversion. OpenForm cannot directly read a `.skp` file.

## Interchange details

| Format | Behavior |
| --- | --- |
| OpenForm | Versioned JSON including hidden layers, part dimensions, material colors, links and camera bookmarks. |
| COLLADA (DAE) | Import static mesh geometry with transforms and first material color per mesh. External textures are ignored. |
| OBJ | Geometry in meters, Y up. Import reads mesh faces. Separate MTL files and textures are ignored. |
| STL | Triangles in millimeters, Z up. OpenForm performs the conversion in both directions. |
| GLB | Static mesh import and export in meters, Y up. Embed resources. Import uses base colors and discards texture maps and animation. |
| DXF | Windows only. ASCII LINE and 3DFACE import and export. Import also reads CIRCLE, ARC and LWPOLYLINE, including elevation, orientation and curved segments. Circles and closed profiles become faces. Arcs and bulges become segmented paths. Export writes millimeters with Z up and flattens faces to triangles. Import groups triangles by layer, converts common declared units and assumes millimeters for unitless files. Blocks, text, paper space, widths and thickness are omitted. |
| PNG | Current viewport with visible dimension labels. Editor controls are excluded. |
| SVG | Section lines and overall measurements of visible parts, with a physical scale of 1:100. |
| CSV | Visible part quantities grouped by layer, name, kind, finish and local dimensions in mm. Irregular parts use their bounding dimensions. |

Model exports include visible geometry, independent of selection and viewport clipping. Verify units, closedness, part clearances and scale in the destination software. Mesh volume estimates assume a consistently oriented closed surface. Section drawings show intersections only. They do not include annotations for construction or manufacturing tolerances.
