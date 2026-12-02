import type { Writable } from 'node:stream';
import type { StreamRequestCallback } from 'homebridge';
import type { Logger } from './logger.js';
import type { StreamingDelegate } from './streamingDelegate.js';
import { FfmpegProgress } from './settings.js';
export declare class FfmpegProcess {
    private readonly process;
    private killTimeout?;
    readonly stdin: Writable;
    constructor(cameraName: string, sessionId: string, videoProcessor: string, ffmpegArgs: string, log: Logger, debug: boolean | undefined, delegate: StreamingDelegate, callback?: StreamRequestCallback);
    parseProgress(data: Uint8Array): FfmpegProgress | undefined;
    stop(): void;
}
//# sourceMappingURL=ffmpeg.d.ts.map