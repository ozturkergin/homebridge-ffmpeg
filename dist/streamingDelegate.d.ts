import type { API, CameraController, CameraStreamingDelegate, HAP, PlatformAccessory, PrepareStreamCallback, PrepareStreamRequest, SnapshotRequest, SnapshotRequestCallback, StreamingRequest, StreamRequestCallback } from 'homebridge';
import { CameraConfig, SessionInfo } from './settings.js';
import type { Logger } from './logger.js';
import { Buffer } from 'node:buffer';
import { Socket } from 'node:dgram';
import { FfmpegProcess } from './ffmpeg.js';
import { RecordingDelegate } from './recordingDelegate.js';
export interface ActiveSession {
    mainProcess?: FfmpegProcess;
    returnProcess?: FfmpegProcess;
    timeout?: NodeJS.Timeout;
    socket?: Socket;
}
export declare class StreamingDelegate implements CameraStreamingDelegate {
    private readonly hap;
    private readonly log;
    private readonly cameraName;
    private readonly videoConfig;
    private readonly videoProcessor;
    readonly controller: CameraController;
    private snapshotPromise?;
    private readonly api;
    private recording;
    private prebuffer;
    recordingDelegate: RecordingDelegate | null;
    pendingSessions: Map<string, SessionInfo>;
    ongoingSessions: Map<string, ActiveSession>;
    timeouts: Map<string, NodeJS.Timeout>;
    constructor(log: Logger, cameraConfig: CameraConfig, api: API, hap: HAP, accessory: PlatformAccessory, videoProcessor?: string);
    private determineResolution;
    fetchSnapshot(snapFilter?: string): Promise<Buffer>;
    resizeSnapshot(snapshot: Buffer, resizeFilter?: string): Promise<Buffer>;
    handleSnapshotRequest(request: SnapshotRequest, callback: SnapshotRequestCallback): Promise<void>;
    prepareStream(request: PrepareStreamRequest, callback: PrepareStreamCallback): Promise<void>;
    private startStream;
    handleStreamRequest(request: StreamingRequest, callback: StreamRequestCallback): void;
    stopStream(sessionId: string): void;
}
//# sourceMappingURL=streamingDelegate.d.ts.map