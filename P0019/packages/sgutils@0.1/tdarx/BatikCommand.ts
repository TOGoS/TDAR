import { FilePath, FSAction } from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';

interface RectangleSize<N> {
	width: N;
	height: N;
}

interface BatikOptions {
	batikCmd: string[],
}

export default class Batik {
	protected batikCmd : string[];
	public constructor(opts:BatikOptions) {
		this.batikCmd = opts.batikCmd;
	}

	getConversionAction(sourcePath:FilePath, targetPath:FilePath, targetSize:RectangleSize<number>) : FSAction {
		/**
		 * Batik doesn't exit with nonzero if it fails!
		 * Therefore our command is a compound commabnd that includes
		 * checking that the resulting file exists
		 * and is non-zero size
		 */
		return {
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction",
			components: [
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RunCommand",
					argv: [...this.batikCmd, sourcePath,
						"-w", ""+targetSize.width,
						"-h", ""+targetSize.height,
						"-d", targetPath
					]
				},
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/AssertFileInfo",
					targetPath,
					targetRequirements: {
						isFile: true,
						minimumSizeBytes: 1,
					}
				}
			]
		}
	}
}
