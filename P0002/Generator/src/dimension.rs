use crate::model::widget::{WidgetBounds, WidgetPosition};
use crate::parse_error;
use crate::util::parse::ParseResult;
use regex::Regex;

type Dim = f32;

lazy_static! {
    static ref DIM_REGEX: Regex =
        Regex::new(r"(?x) ^ \s* ([+-]? \d+ (?:\.\d+)?) (\w+)? \s* $").unwrap();
}

enum DimensionUnit {
    VcvPixel,
    Inch,
    Millimeter,
}
impl DimensionUnit {
    fn parse(name: &str) -> Option<Self> {
        match name {
            "mm" => Some(Self::Millimeter),
            "vcvpx" => Some(Self::VcvPixel),
            "in" => Some(Self::Inch),
            _ => None,
        }
    }
    fn unit_value(&self) -> Dim {
        match self {
            Self::VcvPixel => 1.0,
            Self::Inch => 75.0,
            Self::Millimeter => 75.0 / 25.4,
        }
    }
}

pub fn parse_dimension(dim_str: &str) -> ParseResult<Dim> {
    if let Some(caps) = DIM_REGEX.captures(dim_str) {
        let scalar: Dim = caps.get(1).unwrap().as_str().parse().unwrap();
        match caps.get(2) {
            None => {
                if scalar == 0.0 {
                    return Ok(0.0);
                }
                return parse_error!("Must specify unit for non-zero dimension: '{}'", dim_str);
            }
            Some(unit_name) => {
                if let Some(unit) = DimensionUnit::parse(unit_name.as_str()) {
                    return Ok(scalar * unit.unit_value());
                }
                return parse_error!("Unrecognized dimension unit: '{}'", unit_name.as_str());
            }
        }
    }
    parse_error!("Failed to parse dimension: '{}'", dim_str)
}

pub fn parse_dimension_vec(vec_str: &str) -> ParseResult<Vec<Dim>> {
    let mut result: Vec<Dim> = vec![];
    for dim_str in vec_str.split(',') {
        result.push(parse_dimension(dim_str)?);
    }
    Ok(result)
}

pub fn parse_widget_bounds(bounds_str: &str) -> ParseResult<WidgetBounds> {
    let dim_vec = parse_dimension_vec(bounds_str)?;
    if dim_vec.len() < 4 {
        return parse_error!(
            "Not enough components in widget bounds string: '{}'",
            bounds_str
        );
    }
    if dim_vec.len() > 4 {
        return parse_error!(
            "Too many components in widget bounds string: '{}'",
            bounds_str
        );
    }
    Ok(WidgetBounds {
        x0: dim_vec[0],
        y0: dim_vec[1],
        x1: dim_vec[2],
        y1: dim_vec[3],
    })
}
pub fn parse_widget_position(position_str: &str) -> ParseResult<WidgetPosition> {
    let dim_vec = parse_dimension_vec(position_str)?;
    if dim_vec.len() < 2 {
        return parse_error!(
            "Not enough components in widget position string: '{}'",
            position_str
        );
    }
    if dim_vec.len() > 2 {
        return parse_error!(
            "Too many components in widget position string: '{}'",
            position_str
        );
    }
    Ok(WidgetPosition {
        x: dim_vec[0],
        y: dim_vec[1],
    })
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn test_parse_dim_0() {
        assert_eq!(0.0, parse_dimension("0").unwrap());
    }

    #[test]
    fn test_parse_dim_missing_units() {
        assert!(parse_dimension("1").is_err());
    }

    #[test]
    fn test_parse_dim_0in() {
        assert_eq!(0.0, parse_dimension("0in").unwrap());
    }

    #[test]
    fn test_parse_dim_1in() {
        assert_eq!(75.0, parse_dimension("1in").unwrap());
    }

    #[test]
    fn test_parse_dim_minus1in() {
        assert_eq!(-75.0, parse_dimension("-1in").unwrap());
    }

    #[test]
    fn test_parse_dim_25vcvpx() {
        assert_eq!(25.0, parse_dimension("25vcvpx").unwrap());
    }

    // positions

    #[test]
    fn test_parse_position_0() {
        assert_eq!(
            WidgetPosition { x: 0.0, y: 0.0 },
            parse_widget_position("0,0").unwrap()
        );
    }

    #[test]
    fn test_parse_position_1_with_no_units() {
        assert!(parse_widget_position("0,1").is_err());
    }

    // boyunds

    #[test]
    fn test_parse_bounds_0() {
        assert_eq!(
            WidgetBounds {
                x0: 0.0,
                y0: 0.0,
                x1: 0.0,
                y1: 0.0
            },
            parse_widget_bounds("0,0,0,0").unwrap()
        );
    }
}
