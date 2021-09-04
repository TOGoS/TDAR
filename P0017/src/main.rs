use std::f32::consts::PI;

use hound;

// t: [seconds]
// output should be in [-1, 1]
fn oscillator(t: f32) -> f32 {
    (t * 440.0 * 2.0 * PI).sin()
}

struct ProgramOptions<'a> {
    sample_rate: u32, // [Hertz]
    duration: f32, // [seconds]
    output_filename: &'a str,
}

fn main() {
    let options = ProgramOptions {
        sample_rate: 44100,
        duration: 1.0,
        output_filename: "output.wav"
    };

    write_oscillator(oscillator, options);
}

fn write_oscillator(oscillator: fn(f32) -> f32, options: ProgramOptions) {
    let spec = hound::WavSpec {
        channels: 1,
        sample_rate: options.sample_rate,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };

    let mut writer = hound::WavWriter::create(options.output_filename, spec).unwrap();

    let num_samples = (options.duration * (options.sample_rate as f32)).ceil() as u32;
    for k in 0..num_samples {
        let t = k as f32 / options.sample_rate as f32;
        let sample = oscillator(t);

        // convert sample from f32 to i16
        let amplitude = i16::MAX as f32;
        writer.write_sample((sample * amplitude) as i16).unwrap();
    }
    writer.finalize().unwrap();
}
