# OpenForm 0.1 user guide

## Start and save

Open the built `index.html` with a desktop browser that supports WebGL 2. No server, login, extension or internet connection is needed after building. The first launch displays Cedar House. Click objects to inspect how it was made. Expand folders in **Outliner** to select individual parts. The eye hides a layer. **File → New model** clears the workspace after confirmation. **File → Load Cedar House** brings back the original example.

Click the title to rename the document. Save with **Ctrl+S** to download an editable `.openform` file. **File → Open or import** restores that file or adds a DAE, STL or OBJ. Save before opening a different project. The last workspace is stored in this browser when local storage is available. Storage quotas, private browsing, moving the HTML file or clearing browser data can remove access to this copy. Always keep an explicit file for important work. History lasts for the current session.

## Make a room with a window

1. Create a new model. Choose **Tools → Box by dimensions**. Enter `5 m, 4 m, 3 m` and leave the base center at `0, 0, 0`. Press **Create**.
2. With the box selected, choose **Tools → Profile tools → Offset walls**. Enter `200 mm` thickness and `3 m` height. You now have a hollow perimeter with a 4.6 m by 3.6 m interior.
3. Click the front face of the view cube or choose **Parallel → Front** below the canvas. Press **C** and click near the wall center. Type `600mm` and press Enter. A circular profile appears on the wall.
4. Press **P**. Click inside the circle, enter `-250mm` and press Enter. This cuts through the near wall. Orbit to inspect the opening. A positive dimension builds an outward projection as a separate part.
5. Click **View → Camera views → Home**. Press Space, then click the wall and a material. Use **Export → Section drawing** at Z = 1.5 m to get an SVG floor plan. The drawing contains the geometry crossing the plane, drawn at 1:100 when printed at its natural size.
6. Press **Ctrl+S** to keep the editable model. Use GLB for sharing the appearance, or STL for a mesh in millimeters.

![A 5 m by 4 m wall ring with a circular opening](room.png)

## Draw and edit

| Command | How to use it |
| --- | --- |
| Space | Select. Shift-click adds or removes. Drag a window around object centers. Alt-click picks a single group member. |
| R | Rectangle. Click the start, then the opposite corner, or type signed width and depth separated by a comma. |
| C | Circle. Pick the center, then set a radius. Circles use 64 sides. |
| L | Line. Click consecutive points. Hold Shift to constrain a segment. Return to the first point to close a face. Enter finishes an open polyline. Typed pairs are relative to the first point. |
| P | Push/Pull. Click or drag a face along its normal. Enter a signed distance. Inward pulls on fresh profiles can remove material. |
| M | Move. Drag horizontally or hold Shift to lift. For an exact translation, pick a part and enter X, Y, Z offsets, e.g. `0, 0, 40cm`. |
| Q | Rotate in plan. Drag left or right or enter degrees. Use **Tools → Rotate around axis** to tilt a part or selection. |
| S | Uniform scale. Pick a part and enter a positive factor. Use Properties to change one dimension. |
| B | Paint. Select a swatch, then a part. A swatch applies immediately to a selection. Alt-click with Paint to sample a finish. |
| E | Erase an object. Undo with Ctrl+Z. |
| T | Measure between two points. The ruler in **Properties** shows live world-aligned selection dimensions. |
| O, H, Z | Orbit, pan and zoom. Middle-drag orbits, right-drag pans and the wheel zooms. |
| F | Fit the model. **View → Fit selection** isolates framing around selected parts. |
| Escape | Cancel a gesture and return to Select. |
| Ctrl+A, Ctrl+D, Delete | Select visible parts, duplicate or remove selection. |
| Ctrl+G, Ctrl+Shift+G | Group or ungroup. Groups work as selection sets. |
| Ctrl+Z, Ctrl+Y | Undo or redo. |
| ? | Show keyboard shortcuts. |

The ground uses X and Y, with Z for height. The base center anchors each part. Drawing on a surface uses its local axes. In a blank front or side view, the origin plane faces the camera. The magnet toggles snapping. Change the step in the status bar or choose **Off**. Watch for endpoint and midpoint indicators.

Lengths default to meters. Examples include `1.2`, `1200 mm`, `120 cm`, `4 ft`, `48 in`, `4'` and `48"`. Use a decimal point, one unit per value, and commas between dimensions. The display rounds to 0.00001 m. For precise starts, use the numeric box or cylinder dialog. Position can also be set after creation in **Properties**.

## Work with assemblies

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
| GLB | Export with materials in meters, Y up. |
| PNG | Current WebGL canvas with transparent background. HTML controls and dimension overlays are excluded. |
| SVG | Section lines and overall measurements of visible parts, with a physical scale of 1:100. |
| CSV | Visible part quantities grouped by layer, name, kind, finish and local dimensions in mm. Irregular parts use their bounding dimensions. |

Model exports include visible geometry, independent of selection and viewport clipping. Verify units, closedness, part clearances and scale in the destination software. Mesh volume estimates assume a consistently oriented closed surface. Section drawings show intersections only. They do not include annotations for construction or manufacturing tolerances.
