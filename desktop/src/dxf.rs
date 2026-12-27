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

pub fn decode(input: &str) -> Result<Vec<Item>, String> {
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
        if code == 2 && value == "ENTITIES" {
            section = true
        }
        if code == 0 {
            if section {
                let entity = fields.get(&0).copied().unwrap_or("");
                let is_line = entity == "LINE";
                if is_line || entity == "3DFACE" {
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
                    if count > 300000 || entities.len() + faces.len() > 10000 {
                        return Err("DXF exceeds model limits".into());
                    }
                }
            }
            fields.clear();
            if value == "ENDSEC" {
                section = false
            }
        }
        fields.insert(code, value);
    }
    entities.extend(
        faces
            .into_iter()
            .map(|(layer, vertices)| (layer, false, vertices)),
    );
    if entities.is_empty() {
        return Err("No LINE or 3DFACE entities found in model space".into());
    }
    Ok(entities)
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
        assert_eq!(decode(&out).unwrap(), data)
    }
    #[test]
    fn inches_and_quadrilaterals() {
        let s="9\n$INSUNITS\n70\n1\n0\nSECTION\n2\nENTITIES\n0\n3DFACE\n10\n0\n20\n0\n11\n1\n21\n0\n12\n1\n22\n1\n13\n0\n23\n1\n0\nENDSEC\n0\nEOF\n";
        let result = decode(s).unwrap();
        assert_eq!(result[0].2.len(), 18);
        assert_eq!(result[0].2[3], 0.0254)
    }
    #[test]
    fn rejects_nonfinite_and_unknown() {
        assert!(decode("0\nSECTION\n2\nENTITIES\n0\nLINE\n10\nNaN\n0\nENDSEC").is_err());
        assert!(decode("0\nEOF").is_err())
    }
}
