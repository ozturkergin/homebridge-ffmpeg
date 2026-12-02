import type { Logger } from './logger.js';
import type { MP4Atom } from './settings.js';
import EventEmitter from 'node:events';
import { Mp4Session, PrebufferFmp4 } from './settings.js';
export declare let prebufferSession: Mp4Session;
export declare class PreBuffer {
    prebufferFmp4: Array<PrebufferFmp4>;
    events: EventEmitter<any>;
    released: boolean;
    ftyp: MP4Atom;
    moov: MP4Atom;
    idrInterval: number;
    prevIdr: number;
    private readonly log;
    private readonly ffmpegInput;
    private readonly cameraName;
    private readonly ffmpegPath;
    constructor(log: Logger, ffmpegInput: string, cameraName: string, videoProcessor: string);
    startPreBuffer(): Promise<Mp4Session>;
    getVideo(requestedPrebuffer: number): Promise<Array<string>>;
}
//# sourceMappingURL=prebuffer.d.ts.map