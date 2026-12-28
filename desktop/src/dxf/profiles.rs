use serde::Serialize;
use std::{collections::BTreeMap, f64::consts::TAU};

#[derive(Debug, Serialize)]
pub(super) struct Profile {
    layer: String,
    normal: [f64; 3],
    elevation: f64,
    radius: Option<f64>,
    closed: bool,
    pub(super) points: Vec<[f64; 2]>,
}

fn number(s: &str) -> Result<f64, String> {
    s.parse::<f64>()
        .ok()
        .filter(|x| x.is_finite())
        .ok_or_else(|| "Invalid DXF profile value".into())
}

type Vertex = (f64, f64, f64);
// The bulge is tan(sweep / 4). Work in XY until the host rotates the
// completed profile from the DXF object coordinate system into model space.
fn segment(
    points: &mut Vec<[f64; 2]>,
    (x, y, b): Vertex,
    (x2, y2, _): Vertex,
) -> Result<(), String> {
    if x == x2 && y == y2 {
        return Ok(());
    }
    points.push([x, y]);
    if b.abs() < 1e-9 {
        return Ok(());
    }
    let sweep = 4. * b.atan();
    let n = (64. * sweep.abs() / TAU).ceil().max(2.) as usize;
    let k = (1. / b - b) / 4.;
    let cx = (x + x2) / 2. - (y2 - y) * k;
    let cy = (y + y2) / 2. + (x2 - x) * k;
    if points.len() + n - 1 > 1000 {
        return Err("DXF curve has over 1,000 points".into());
    }
    for i in 1..n {
        let (s, c) = (sweep * i as f64 / n as f64).sin_cos();
        points.push([
            cx + (x - cx) * c - (y - cy) * s,
            cy + (x - cx) * s + (y - cy) * c,
        ]);
    }
    Ok(())
}

pub(super) fn read(
    kind: &str,
    layer: String,
    fields: &BTreeMap<u16, &str>,
    raw: &[(u16, &str)],
    scale: f64,
) -> Result<Profile, String> {
    let get = |key, default: Option<f64>| match fields.get(&key) {
        Some(value) => number(value),
        None => default.ok_or_else(|| String::from("Missing DXF profile field")),
    };
    let normal = [
        get(210, Some(0.))?,
        get(220, Some(0.))?,
        get(230, Some(1.))?,
    ];
    let norm = normal[0].hypot(normal[1]).hypot(normal[2]);
    if !norm.is_finite() || norm < 1e-12 {
        return Err("Invalid extrusion direction".into());
    }
    let mut profile = Profile {
        layer,
        normal: normal.map(|v| v / norm),
        elevation: get(if kind == "LWPOLYLINE" { 38 } else { 30 }, Some(0.))? * scale,
        radius: None,
        closed: false,
        points: vec![],
    };
    let pts = &mut profile.points;
    if kind == "LWPOLYLINE" {
        let mut vertices: Vec<Vertex> = Vec::new();
        for &(key, s) in raw {
            if key == 10 {
                vertices.push((number(s)? * scale, f64::NAN, 0.));
            } else {
                let v = vertices
                    .last_mut()
                    .ok_or("Expected vertex X before Y or bulge")?;
                if key == 20 {
                    v.1 = number(s)? * scale
                }
                if key == 42 {
                    v.2 = number(s)?
                }
            }
        }
        let n = vertices.len();
        if n < 2
            || n > 1000
            || get(90, None)? != n as f64
            || vertices.iter().any(|v| !v.1.is_finite())
        {
            return Err("Invalid lightweight polyline vertices".into());
        }
        let flags = fields
            .get(&70)
            .copied()
            .unwrap_or("0")
            .parse::<u16>()
            .map_err(|_| "Invalid polyline flags")?;
        profile.closed = flags & 1 == 1;
        for pair in vertices.windows(2) {
            segment(pts, pair[0], pair[1])?
        }
        let last = vertices[n - 1];
        if profile.closed {
            segment(pts, last, vertices[0])?
        } else {
            pts.push([last.0, last.1])
        }
        if pts.len() < if profile.closed { 3 } else { 2 } {
            return Err("Degenerate polyline".into());
        }
    } else {
        let x = get(10, None)? * scale;
        let y = get(20, None)? * scale;
        let r = get(40, None)? * scale;
        if !(0. < r && r <= 50000.) {
            return Err("Invalid circle or arc radius".into());
        }
        if kind == "CIRCLE" {
            profile.closed = true;
            profile.radius = Some(r);
            pts.push([x, y])
        } else {
            let start = get(50, None)?.to_radians();
            let sweep = (get(51, None)?.to_radians() - start).rem_euclid(TAU);
            if sweep < 1e-9 {
                return Err("Empty DXF arc".into());
            }
            let n = (64. * sweep / TAU).ceil().max(2.) as usize;
            for i in 0..=n {
                let (s, c) = (start + sweep * i as f64 / n as f64).sin_cos();
                pts.push([x + r * c, y + r * s])
            }
        }
    }
    if pts.len() > 1000
        || pts
            .iter()
            .flatten()
            .chain([&profile.elevation])
            .any(|v| !v.is_finite() || v.abs() > 100000.)
    {
        return Err("DXF profile exceeds model limits".into());
    }
    Ok(profile)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn signs_and_endpoints() {
        for sign in [-1., 1.] {
            let mut v = vec![];
            segment(&mut v, (0., 0., sign), (2., 0., 0.)).unwrap();
            assert_eq!(v.len(), 32);
            assert!((v[16][0] - 1.).abs() < 1e-9);
            assert!((v[16][1] + sign).abs() < 1e-9)
        }
    }
}
