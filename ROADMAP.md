# Roadmap

The long-term goal is a general free modeling editor. This is a proposed backlog. Changes should be tied to a repeatable modeling task.

## Good first contributions

- Add a test for a tilted rectangle drawn on a rotated box. Check extrusion along its local normal.
- Add a named material swatch with a documented source and a deterministic appearance.
- Improve keyboard navigation through the view cube and command menus.
- Add a metric and imperial display selector without changing document units.
- Supply a small original DAE test fixture with mirrored instances and known bounds.

## Geometry and editing priorities

1. Add a half-edge representation for shared vertices, edge splitting and automatic face creation in connected sketches. Preserve the independent part workflow and provide file migration.
2. Support arcs, tangents, parallel and perpendicular inference, axis locking and edit-in-place measurements. Test endpoint behavior at different zoom levels.
3. Add a section and path sweep with stable orientation through corners. Then develop bevels, fillets, shell operations and topology checks.
4. Give groups nested transforms and persistent component definitions, with a clear rule for which overrides are local. Support per-face materials and UV mapping.
5. Move tessellation, imports and solid operations to workers. Benchmark viewport latency and memory on versioned, redistributable models. Replace full-document snapshots with reversible commands.

## Interoperability and distribution

- Expand neutral file exchange, prioritizing GLB import, DXF drawings, IFC structure and preservation of layer and material metadata.
- Evaluate native SKP interoperability separately with documented redistribution rights and independently authored test files. The existing build has no SKP dependency.
- Add pinned, editable dimensions, page layouts, print previews and title blocks.
- Improve accessibility and tablet workflows, run cross-browser tests and package signed desktop builds only after the offline workflow is stable.
