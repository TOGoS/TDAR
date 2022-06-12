import {
	MCAS,
	PiecewiseLinearWave,
	SampleChunkable,
} from './mcastypes.ts';

export function isSampleChunkable(mcas:MCAS) : mcas is SampleChunkable {
	if( typeof (mcas as SampleChunkable).getSampleChunks == 'function' ) {
		return true;
	} else {
		return false;
	}
}

export function isPiecewiseLinearWave(mcas:MCAS) : mcas is PiecewiseLinearWave {
	const maybePwl = mcas as Partial<PiecewiseLinearWave>;
	if( maybePwl.cycleCount == undefined ) return false;
	if( maybePwl.sampleSlopes == undefined ) return false;
	if( maybePwl.sampleValues == undefined ) return false;
	return true;
}
