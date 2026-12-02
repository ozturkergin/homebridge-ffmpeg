import type { Server } from 'node:net';
import type { Readable } from 'node:stream';
import type { API, CameraController, CameraRecordingConfiguration, CameraRecordingDelegate, HAP, HDSProtocolSpecificErrorReason, RecordingPacket } from 'homebridge';
import type { VideoConfig } from './settings.js';
import type { Logger } from './logger.js';
import { Buffer } from 'node:buffer';
import { MP4Atom } from './settings.js';
export declare function listenServer(server: Server, log: Logger): Promise<number>;
export declare function readLength(readable: Readable, length: number): Promise<Buffer>;
export declare function parseFragmentedMP4(readable: Readable): AsyncGenerator<MP4Atom>;
export declare class RecordingDelegate implements CameraRecordingDelegate {
    updateRecordingActive(active: boolean): Promise<void>;
    updateRecordingConfiguration(configuration: CameraRecordingConfiguration | undefined): Promise<void>;
    handleRecordingStreamRequest(streamId: number): AsyncGenerator<RecordingPacket, any, any>;
    closeRecordingStream(streamId: number, reason: HDSProtocolSpecificErrorReason | undefined): void;
    private readonly hap;
    private readonly log;
    private readonly cameraName;
    private readonly videoConfig;
    private process;
    private readonly videoProcessor;
    readonly controller?: CameraController;
    private preBufferSession?;
    private preBuffer?;
    private currentRecordingConfiguration?;
    private activeFFmpegProcesses;
    private streamAbortControllers;
    constructor(log: Logger, cameraName: string, videoConfig: VideoConfig, api: API, hap: HAP, videoProcessor?: string);
    startPreBuffer(): Promise<void>;
    handleFragmentsRequests(configuration: CameraRecordingConfiguration, streamId: number): AsyncGenerator<Buffer, void, unknown>;
    private startFFMPegFragmetedMP4Session;
}
//# sourceMappingURL=recordingDelegate.d.ts.map