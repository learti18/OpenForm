//! ASCII DXF model space. Convert meters (Y up) to millimeters (Z up).
use std::{collections::BTreeMap, fmt::Write};

pub type Item = (String, bool, Vec<f64>);
fn point(out: &mut String, n: usize, v: &[f64]) {
    for (code, axis) in [(10 + n, v[0]), (20 + n, -v[2]), (30 + n, v[1])] {
        writeln!(out, "{code}\n{:.6}", axis * 1000.).unwrap();
    }
}
pub fn encode(items: &[Item]) -> Result<String, String> {
    let mut out=String::from("0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n");
    let mut count = 0;
    for (label, line, data) in items {
        let name: String = label
            .chars()
            .take(30)
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '-' {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        let layer = if name.is_empty() { "0" } else { &name };
        if data.iter().any(|v| !v.is_finite() || v.abs() > 1e6) {
            return Err("Invalid coordinates".into());
        }
        if *line {
            if data.len() % 3 != 0 {
                return Err("Invalid line coordinates".into());
            }
            for i in (3..data.len()).step_by(3) {
                writeln!(out, "0\nLINE\n8\n{layer}").unwrap();
                point(&mut out, 0, &data[i - 3..]);
                point(&mut out, 1, &data[i..]);
                count += 1;
            }
        } else {
            if data.len() % 9 != 0 {
                return Err("Invalid triangle coordinates".into());
            }
            for triangle in data.chunks_exact(9) {
                writeln!(out, "0\n3DFACE\n8\n{layer}").unwrap();
                for corner in 0..4 {
                    point(&mut out, corner, &triangle[3 * corner.min(2)..])
                }
                count += 1;
            }
        }
    }
    if count == 0 {
        return Err("No visible geometry".into());
    }
    out.push_str("0\nENDSEC\n0\nEOF\n");
    Ok(out)
}

mod profiles;

#[derive(serde::Serialize, Debug, Default)]
pub struct Drawing {
    items: Vec<Item>,
    profiles: Vec<profiles::Profile>,
    skipped: usize,
}
pub fn decode(input: &str) -> Result<Drawing, String> {
    let mut drawing = Drawing::default();
    let mut raw = Vec::new();
    let mut point_count = 0;
    let mut lines = input.trim_start_matches('\u{feff}').lines();
    let mut section = false;
    let mut scale = 0.001;
    let mut units = false;
    let mut entities = Vec::new();
    let mut faces: BTreeMap<String, Vec<f64>> = BTreeMap::new();
    let mut fields: BTreeMap<u16, &str> = BTreeMap::new();
    let mut count = 0;
    loop {
        let Some(key) = lines.next() else { break };
        let code = key.trim().parse::<u16>().map_err(|_| "Use ASCII DXF")?;
        let value = lines.next().ok_or("Truncated DXF")?.trim();
        if code == 9 {
            units = value == "$INSUNITS"
        }
        if units && code == 70 {
            scale = match value {
                "0" | "4" => 0.001,
                "1" => 0.0254,
                "2" => 0.3048,
                "5" => 0.01,
                "6" => 1.,
                "7" => 1000.,
                _ => return Err("Unsupported DXF length unit".into()),
            };
            units = false;
        }
        if code == 2 && value == "ENTITIES" && fields.get(&0) == Some(&"SECTION") {
            section = true
        }
        if code == 0 {
            if section {
                let entity = fields.get(&0).copied().unwrap_or("");
                let is_line = entity == "LINE";
                if fields.get(&67) == Some(&"1") {
                    drawing.skipped += 1;
                } else if matches!(entity, "CIRCLE" | "ARC" | "LWPOLYLINE") {
                    let name = fields
                        .get(&8)
                        .copied()
                        .unwrap_or("0")
                        .chars()
                        .take(100)
                        .collect();
                    let curve = profiles::read(entity, name, &fields, &raw, scale)?;
                    point_count += curve.points.len();
                    drawing.profiles.push(curve);
                } else if is_line || entity == "3DFACE" {
                    let coord = |index: u16, optional: bool| -> Result<f64, String> {
                        let raw = fields
                            .get(&index)
                            .copied()
                            .or(if optional { Some("0") } else { None })
                            .ok_or("Missing coordinate")?;
                        let v = raw.parse::<f64>().map_err(|_| "Invalid coordinate")? * scale;
                        if v.is_finite() && v.abs() < 100000. {
                            Ok(v)
                        } else {
                            Err("Coordinates out of range".into())
                        }
                    };
                    let at = |i| -> Result<[f64; 3], String> {
                        Ok([
                            coord(10 + i, false)?,
                            coord(30 + i, true)?,
                            -coord(20 + i, false)?,
                        ])
                    };
                    let layer: String = fields
                        .get(&8)
                        .copied()
                        .unwrap_or("0")
                        .chars()
                        .take(100)
                        .collect();
                    let a = at(0u16)?;
                    let b = at(1u16)?;
                    if is_line {
                        if a != b {
                            point_count += 2;
                            entities.push((layer, true, [a, b].concat()))
                        }
                    } else {
                        let c = at(2u16)?;
                        let t = faces.entry(layer).or_default();
                        t.extend([a, b, c].concat());
                        count += 1;
                        if fields.contains_key(&13) {
                            let d = at(3u16)?;
                            if c != d && a != d {
                                t.extend([a, c, d].concat());
                                count += 1;
                            }
                        }
                    }
                } else if !matches!(entity, "SECTION" | "" | "SEQEND") {
                    drawing.skipped += 1;
                }
                if count > 300000
                    || point_count > 50000
                    || entities.len() + faces.len() + drawing.profiles.len() > 10000
                {
                    return Err("DXF exceeds model limits".into());
                }
            }
            raw.clear();
            fields.clear();
            if value == "ENDSEC" {
                section = false
            }
        }
        if section && fields.get(&0) == Some(&"LWPOLYLINE") && matches!(code, 10 | 20 | 42) {
            if raw.len() >= 3000 {
                return Err("Too many DXF vertices".into());
            }
            raw.push((code, value))
        }
        fields.insert(code, value);
    }
    entities.extend(
        faces
            .into_iter()
            .map(|(layer, vertices)| (layer, false, vertices)),
    );
    if section {
        return Err("Truncated DXF entities section".into());
    }
    if entities.is_empty() && drawing.profiles.is_empty() {
        return Err("No supported model space entities found".into());
    }
    drawing.items = entities;
    Ok(drawing)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn round_trip() {
        let data = vec![
            ("A".into(), true, vec![0., 0., 0., 1., 2., 3.]),
            ("B".into(), false, vec![0., 0., 0., 1., 0., 0., 1., 1., 0.]),
        ];
        let out = encode(&data).unwrap();
        assert!(out.contains("21\n-3000.000000\n31\n2000.000000"));
        assert_eq!(decode(&out).unwrap().items, data)
    }
    #[test]
    fn inches_and_quadrilaterals() {
        let s="9\n$INSUNITS\n70\n1\n0\nSECTION\n2\nENTITIES\n0\n3DFACE\n10\n0\n20\n0\n11\n1\n21\n0\n12\n1\n22\n1\n13\n0\n23\n1\n0\nENDSEC\n0\nEOF\n";
        let result = decode(s).unwrap().items;
        assert_eq!(result[0].2.len(), 18);
        assert_eq!(result[0].2[3], 0.0254)
    }
    #[test]
    fn reads_mixed_profiles_and_counts_omissions() {
        let data="0\nSECTION\n2\nENTITIES\n0\nLWPOLYLINE\n8\nKitchen\n90\n3\n38\n1200\n70\n129\n10\n0\n20\n0\n42\n1\n10\n2000\n20\n0\n10\n0\n20\n2000\n0\nARC\n10\n0\n20\n0\n40\n2000\n50\n270\n51\n0\n0\nCIRCLE\n10\n2000\n20\n1000\n40\n500\n210\n2\n220\n0\n230\n0\n0\nTEXT\n1\nTest\n0\nLINE\n67\n1\n0\nENDSEC\n0\nEOF";
        let d = decode(data).unwrap();
        assert_eq!(d.skipped, 2);
        let p = serde_json::to_value(&d).unwrap();
        let curves = &p["profiles"];
        assert_eq!(curves[0]["layer"], "Kitchen");
        assert_eq!(curves[0]["closed"], true);
        assert_eq!(curves[0]["elevation"], 1.2);
        assert_eq!(curves[0]["points"][16][1], -1.);
        assert_eq!(curves[1]["points"].as_array().unwrap().len(), 17);
        assert_eq!(curves[1]["points"][16][0], 2.);
        assert_eq!(curves[2]["radius"], 0.5);
        assert_eq!(curves[2]["normal"][0], 1.);
    }
    #[test]
    fn rejects_invalid_profiles() {
        for entity in [
            "CIRCLE\n10\n0\n20\n0\n40\n-1",
            "LWPOLYLINE\n90\n2\n10\n10\n20\n4\n10\n0",
            "ARC\n10\n0\n20\n0\n40\n1\n50\nNaN\n51\n90",
        ] {
            assert!(decode(&format!(
                "0\nSECTION\n2\nENTITIES\n0\n{entity}\n0\nENDSEC\n0\nEOF"
            ))
            .is_err())
        }
    }
    #[test]
    fn rejects_nonfinite_and_unknown() {
        assert!(decode("0\nSECTION\n2\nENTITIES\n0\nLINE\n10\nNaN\n0\nENDSEC").is_err());
        assert!(decode("0\nEOF").is_err())
    }
}
