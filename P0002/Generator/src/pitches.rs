use regex::Regex;

/// Offset from A in 1/12 octave
fn pitch_offset(note_name: &str) -> Option<i32> {
    match note_name {
        "c" => Some(3),
        "c\u{266f}" | "d\u{266d}" => Some(4),
        "d" => Some(5),
        "d\u{266f}" | "e\u{266d}" => Some(6),
        "e" => Some(7),
        "f" => Some(8),
        "f\u{266f}" | "g\u{266d}" => Some(9),
        "g" => Some(10),
        "g\u{266f}"|"a\u{266d}" => Some(11),
        "a" => Some(12),
        "a\u{266f}" | "b\u{266d}" => Some(13),
        "b" => Some(14),
        _ => None,
    }
}

fn octave_relative_frequency(octaves: f64) -> f64 {
    2f64.powf(octaves)
}
fn semitone_relative_frequency(semitones: f64) -> f64 {
    octave_relative_frequency(semitones / 12.0)
}

pub struct MidiPitch {
    /// C-1 is 0
    pub number: i32,
}

impl MidiPitch {
    pub fn relative_frequency(&self, relative_to: &MidiPitch) -> f64 {
        semitone_relative_frequency((self.number - relative_to.number) as f64)
    }
}

lazy_static! {
    //pub static ref C0: MidiPitch = MidiPitch { number: 12 };
    pub static ref A4: MidiPitch = MidiPitch { number: 69 };
    pub static ref C4: MidiPitch = MidiPitch { number: 60 };
    static ref NAMED_PITCH_REGEX: Regex =
        Regex::new(r"(?x) (?i) ([a-g][\u{266f}\u266d]?)([+-]?\d+) $").unwrap();
}

pub fn numbered_pitch(number: i32) -> MidiPitch {
    MidiPitch { number: number }
}

pub fn parse_pitch(name: &str) -> Option<MidiPitch> {
    NAMED_PITCH_REGEX.captures(name).and_then(|cap| {
        pitch_offset(cap.get(1).unwrap().as_str()).map(|offset| MidiPitch {
            number: offset + 9 + 12 * cap.get(2).unwrap().as_str().parse::<i32>().unwrap(),
        })
    })
}

#[cfg(test)]
mod test {
    use super::*;

    // MIDI note numbers taken from chart on https://en.wikipedia.org/wiki/Scientific_pitch_notation

    #[test]
    fn test_parse_a4() {
        let pitch = parse_pitch("a4");
        assert!(pitch.is_some());
        assert_eq!(69, pitch.unwrap().number); // nice
    }

    #[test]
    fn test_parse_c4() {
        let pitch = parse_pitch("c4");
        assert!(pitch.is_some());
        assert_eq!(60, pitch.unwrap().number);
    }

    #[test]
    fn test_parse_aflat4() {
        let pitch = parse_pitch("a\u{266d}4");
        assert!(pitch.is_some());
        assert_eq!(68, pitch.unwrap().number);
    }

    #[test]
    fn test_parse_csharp4() {
        let pitch = parse_pitch("c\u{266f}4");
        assert!(pitch.is_some());
        assert_eq!(61, pitch.unwrap().number);
    }

    #[test]
    fn test_parse_a0() {
        let pitch = parse_pitch("a0");
        assert!(pitch.is_some());
        assert_eq!(21, pitch.unwrap().number);
    }
    
    #[test]
    fn test_parse_gminus1() {
        let pitch = parse_pitch("g-1");
        assert!(pitch.is_some());
        assert_eq!(7, pitch.unwrap().number);
    }
    
    #[test]
    fn test_relative_frequency() {
        assert!(numbered_pitch(24).relative_frequency(&numbered_pitch(12)) == 2.0);
    }
}
