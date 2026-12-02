import type { ChildProcess } from 'child_process';
import type { PlatformAccessory, PlatformIdentifier, PlatformName, SRTPCryptoSuites } from 'homebridge';
import type { Server, Socket } from 'net';
import { Type } from 'pick-port';
export declare const PLUGIN_NAME = "@homebridge-plugins/homebridge-camera-ffmpeg";
export declare const PLATFORM_NAME = "Camera-ffmpeg";
export declare const ffmpegPathString: string;
export declare const defaultPrebufferDuration = 15000;
export declare const PREBUFFER_LENGTH = 4000;
export declare const FRAGMENTS_LENGTH = 4000;
export interface MqttAction {
    accessory: PlatformAccessory;
    active: boolean;
    doorbell: boolean;
}
export interface AutomationReturn {
    error: boolean;
    message: string;
    cooldownActive?: boolean;
}
export interface Go2RtcConfig {
    enabled?: boolean;
    binaryPath?: string;
    apiPort?: number;
    rtspPort?: number;
    localApi?: boolean;
    configPath?: string;
    debug?: boolean;
}
export interface FfmpegPlatformConfig {
    platform: PlatformName | PlatformIdentifier;
    name?: string;
    videoProcessor?: string;
    go2rtc?: Go2RtcConfig;
    mqtt?: string;
    portmqtt?: number;
    tlsmqtt?: boolean;
    usermqtt?: string;
    passmqtt?: string;
    porthttp?: number;
    localhttp?: boolean;
    cameras?: Array<CameraConfig>;
}
export interface CameraConfig {
    name?: string;
    manufacturer?: string;
    model?: string;
    serialNumber?: string;
    firmwareRevision?: string;
    motion?: boolean;
    doorbell?: boolean;
    switches?: boolean;
    motionTimeout?: number;
    motionDoorbell?: boolean;
    mqtt?: MqttCameraConfig;
    videoConfig?: VideoConfig;
}
export interface VideoConfig {
    source?: string;
    stillImageSource?: string;
    go2rtcSource?: string;
    go2rtcStream?: string;
    returnAudioTarget?: string;
    maxStreams?: number;
    maxWidth?: number;
    maxHeight?: number;
    maxFPS?: number;
    maxBitrate?: number;
    forceMax?: boolean;
    vcodec?: string;
    packetSize?: number;
    videoFilter?: string;
    encoderOptions?: string;
    mapvideo?: string;
    mapaudio?: string;
    audio?: boolean;
    debug?: boolean;
    debugReturn?: boolean;
    recording?: boolean;
    prebuffer?: boolean;
}
export interface MqttCameraConfig {
    motionTopic?: string;
    motionMessage?: string;
    motionResetTopic?: string;
    motionResetMessage?: string;
    doorbellTopic?: string;
    doorbellMessage?: string;
}
export interface FfmpegProgress {
    frame: number;
    fps: number;
    stream_q: number;
    bitrate: number;
    total_size: number;
    out_time_us: number;
    out_time: string;
    dup_frames: number;
    drop_frames: number;
    speed: number;
    progress: string;
}
export interface PrebufferFmp4 {
    atom: MP4Atom;
    time: number;
}
export interface Mp4Session {
    server: Server;
    process: ChildProcess;
}
export interface SessionInfo {
    address: string;
    ipv6: boolean;
    videoPort: number;
    videoReturnPort: number;
    videoCryptoSuite: SRTPCryptoSuites;
    videoSRTP: Buffer;
    videoSSRC: number;
    audioPort: number;
    audioReturnPort: number;
    audioCryptoSuite: SRTPCryptoSuites;
    audioSRTP: Buffer;
    audioSSRC: number;
}
export interface ResolutionInfo {
    width: number;
    height: number;
    videoFilter?: string;
    snapFilter?: string;
    resizeFilter?: string;
}
export interface MP4Atom {
    header: Buffer;
    length: number;
    type: string;
    data: Buffer;
}
export interface FFMpegFragmentedMP4Session {
    socket: Socket;
    cp: ChildProcess;
    generator: AsyncGenerator<MP4Atom>;
}
export interface PickPortOptions {
    type: Type;
    ip?: string;
    minPort?: number;
    maxPort?: number;
    reserveTimeout?: number;
}
export declare function redactCredentials(command: string): string;
export declare function getVersion(): any;
//# sourceMappingURL=settings.d.ts.map