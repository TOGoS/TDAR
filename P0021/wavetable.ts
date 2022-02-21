export interface SimpleSample {
	sampleValues: ArrayLike<number>;
}

export interface SimpleSampleWithOffset {
	sampleValues: ArrayLike<number>;
	sampleOffset: number; // what point within each sample's period does the sample value represent? 0-1; 0 is reasonable default
}

export interface LinterpSample extends SimpleSample {
	sampleRightSlopes: ArrayLike<number>;
}

export interface SampledWaveform<SD=LinterpSample> {
	sampleData: SD;
	/** How many loops are represented by the sample data? */
	cyclesSampled: number;
}
