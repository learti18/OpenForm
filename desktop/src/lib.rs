//! Geometry checks and durable storage shared by the desktop application and tests.
use serde::Serialize;
use std::{
    collections::HashMap,
    io::{self, Write},
    path::Path,
};

pub fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let folder = path
        .parent()
        .ok_or_else(|| io::Error::other("Missing output folder"))?;
    let mut tmp = tempfile::NamedTempFile::new_in(folder)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?;
    tmp.persist(path).map_err(|e| e.error)?;
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub triangles: usize,
    pub vertices: usize,
    pub boundaries: usize,
    pub non_manifold: usize,
    pub inconsistent: usize,
    pub degenerate: usize,
    pub area: f64,
    pub signed_volume: f64,
}

type Point = [f64; 3];
fn delta(a: Point, b: Point) -> Point {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn cross(a: Point, b: Point) -> Point {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}
fn dot(a: Point, b: Point) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/// Input is an unindexed, consistently oriented triangle list in meters.
/// Weld tessellation seams on a 1 micrometer grid for edge incidence only.
pub fn inspect(data: &[f64]) -> Result<Report, String> {
    if data.is_empty()
        || data.len() % 9 != 0
        || data.len() > 2_700_000
        || data.iter().any(|x| !x.is_finite() || x.abs() > 1e6)
    {
        return Err("Expected a finite mesh of 1 to 300,000 triangles".into());
    }
    let mut vertices = HashMap::new();
    let mut edges: HashMap<(usize, usize), (usize, i32)> = HashMap::new();
    let mut area = 0.;
    let mut signed_volume = 0.;
    let mut degenerate = 0;
    let origin = [data[0], data[1], data[2]];
    for tri in data.chunks_exact(9) {
        let p = |i: usize| [tri[i], tri[i + 1], tri[i + 2]];
        let [a, b, c] = [p(0), p(3), p(6)];
        let normal = cross(delta(b, a), delta(c, a));
        let ids = [a, b, c].map(|point| {
            let k = point.map(|x| (x * 1e6).round() as i64);
            let n = vertices.len();
            *vertices.entry(k).or_insert(n)
        });
        if dot(normal, normal) < 1e-28 || ids[0] == ids[1] || ids[1] == ids[2] || ids[2] == ids[0] {
            degenerate += 1;
            continue;
        }
        area += dot(normal, normal).sqrt() / 2.;
        signed_volume += dot(delta(a, origin), normal) / 6.;
        for i in 0..3 {
            let (u, v) = (ids[i], ids[(i + 1) % 3]);
            let incidence = edges.entry((u.min(v), u.max(v))).or_default();
            incidence.0 += 1;
            incidence.1 += if u < v { 1 } else { -1 };
        }
    }
    Ok(Report {
        triangles: data.len() / 9,
        vertices: vertices.len(),
        area,
        signed_volume,
        degenerate,
        boundaries: edges.values().filter(|e| e.0 == 1).count(),
        non_manifold: edges.values().filter(|e| e.0 > 2).count(),
        inconsistent: edges.values().filter(|e| e.0 == 2 && e.1 != 0).count(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn tetra() -> Vec<f64> {
        let (o, x, y, z) = ([0., 0., 0.], [1., 0., 0.], [0., 1., 0.], [0., 0., 1.]);
        [o, y, x, o, x, z, o, z, y, x, y, z]
            .into_iter()
            .flatten()
            .collect()
    }
    #[test]
    fn tetrahedron() {
        let r = inspect(&tetra()).unwrap();
        assert_eq!(
            (
                r.vertices,
                r.triangles,
                r.boundaries,
                r.inconsistent,
                r.non_manifold
            ),
            (4, 4, 0, 0, 0)
        );
        assert!((r.signed_volume - 1. / 6.).abs() < 1e-13);
        assert!((r.area - 1.5 - 3f64.sqrt() / 2.).abs() < 1e-13);
    }
    #[test]
    fn diagnoses_edges() {
        let mut v = tetra();
        assert_eq!(inspect(&v[9..]).unwrap().boundaries, 3);
        for i in 0..3 {
            v.swap(i, i + 3)
        }
        assert_eq!(inspect(&v).unwrap().inconsistent, 3);
        v.extend_from_within(0..9);
        assert_eq!(inspect(&v).unwrap().non_manifold, 3);
    }
    #[test]
    fn diagnoses_degenerate_faces() {
        assert!(inspect(&[f64::NAN; 9]).is_err());
        assert!(inspect(&[0.; 8]).is_err());
        assert_eq!(inspect(&[0.; 9]).unwrap().degenerate, 1);
    }
    #[test]
    fn atomic_replace() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("test.openform");
        write_atomic(&file, b"old").unwrap();
        write_atomic(&file, b"new").unwrap();
        assert_eq!(std::fs::read(file).unwrap(), b"new");
    }
}
