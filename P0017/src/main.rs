use std::f32::consts::PI;

use hound;

// t: [seconds]
// output should be in [-1, 1]
fn oscillator(t: f32) -> f32 {
    (t * 440.0 * 2.0 * PI).sin()
}

fn main() {
    const SAMPLE_RATE: u32 = 44100; // [Hertz]
    const DURATION: f32 = 1.0; // [seconds]
    const OUTPUT_FILENAME: &str = "output.wav";

    let spec = hound::WavSpec {
        channels: 1,
        sample_rate: SAMPLE_RATE,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };

    let mut writer = hound::WavWriter::create(OUTPUT_FILENAME, spec).unwrap();

    let num_samples = (DURATION * (SAMPLE_RATE as f32)).ceil() as u32;
    for k in 0..num_samples {
        let t = k as f32 / SAMPLE_RATE as f32;
        let sample = oscillator(t);

        // convert sample from f32 to i16
        let amplitude = i16::MAX as f32;
        writer.write_sample((sample * amplitude) as i16).unwrap();
    }
    writer.finalize().unwrap();
}
