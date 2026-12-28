# Roadmap

See the [workflow comparison](docs/parity.md) for tested behavior and outstanding differences from SketchUp. The long-term goal is a free, general-purpose editor. This is a proposed backlog. Changes should be tied to a repeatable modeling task.

## Good first contributions

- Add a test for a tilted rectangle drawn on a rotated box. Check extrusion along its local normal.
- Add a named material swatch with a documented source and a deterministic appearance.
- Improve keyboard navigation through the view cube and command menus.
- Add a metric and imperial display selector without changing document units.
- Supply a small original DAE test fixture with mirrored instances and known bounds.

## Geometry and editing priorities

1. Extend planar region extraction to persistent shared edges and vertices across 3D faces. Preserve the independent part workflow and provide file migration.
2. Add tangent, parallel and perpendicular inference, parameter editing for arcs, and edit-in-place measurements. Test endpoint behavior at different zoom levels.
3. Extend the existing planar path sweep to closed loops and nonplanar paths. Then develop bevels, fillets, shell operations and topology checks.
4. Give groups nested transforms and persistent component definitions, with a clear rule for which overrides are local. Retain per-face materials through topology changes and add UV tools.
5. Move tessellation, imports and solid operations to workers. Benchmark viewport latency and memory on versioned, redistributable models. Replace full-document snapshots with reversible commands.

## Interoperability and distribution

- Expand neutral file exchange, prioritizing GLB materials, DXF blocks and legacy POLYLINE records, IFC structure and preservation of layer and material metadata.
- Evaluate native SKP interoperability separately with documented redistribution rights and independently authored test files. The existing build has no SKP dependency.
- Extend attached dimensions with radial and angle tools, page layouts, print previews and title blocks.
- Improve accessibility and tablet workflows, run cross-browser tests and sign the Windows packages and validate Mac and Linux hosts.
