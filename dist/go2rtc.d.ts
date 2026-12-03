import type { Logger } from './logger.js';
import type { Go2RtcConfig } from './settings.js';
export declare const GO2RTC_VERSION = "v1.10.0";
export declare const DEFAULT_GO2RTC_API_PORT = 1984;
export declare const DEFAULT_GO2RTC_RTSP_PORT = 8554;
export interface Go2RtcAsset {
    filename: string;
    sha256: string;
    archive: 'none' | 'tar.gz' | 'zip';
    binaryName: string;
}
export declare function resolveGo2RtcAsset(platform?: string, arch?: string, armVersion?: string): Go2RtcAsset;
export declare function sanitizeStreamName(name: string): string;
export declare function isGo2RtcSourceUrl(value: string): boolean;
export declare function verifySha256(data: Buffer, expectedSha256: string): boolean;
export declare function getLocalIpAddress(): string;
export interface Go2RtcConfigSummary {
    apiAuthConfigured: boolean;
    xiaomiAccountIds: string[];
}
export declare function inspectGo2RtcConfig(configPath: string): Go2RtcConfigSummary;
export declare class Go2RtcManager {
    private readonly log;
    private readonly config;
    private readonly dataDir;
    private readonly apiPort;
    private readonly rtspPort;
    private readonly localApi;
    private readonly configPath;
    private readonly streams;
    private process?;
    private restartTimer?;
    private restartAttempts;
    private stopping;
    constructor(log: Logger, storagePath: string, config?: Go2RtcConfig);
    getApiPort(): number;
    getRtspPort(): number;
    getConfigPath(): string;
    getRtspUrl(streamName: string): string;
    getSnapshotUrl(streamName: string): string;
    addStream(streamName: string, sourceUrl: string): void;
    ensureConfigFile(): void;
    ensureBinary(): Promise<string>;
    start(): Promise<void>;
    private spawnProcess;
    fetchActiveStreams(): Promise<string[]>;
    logStartupSummary(pid?: number): Promise<void>;
    waitUntilReady(timeoutMs?: number): Promise<boolean>;
    registerAllStreams(): Promise<void>;
    registerStream(streamName: string, sourceUrl: string): Promise<void>;
    stop(): void;
}
//# sourceMappingURL=go2rtc.d.ts.map