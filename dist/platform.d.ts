import type { API, DynamicPlatformPlugin, Logging, PlatformAccessory, PlatformConfig } from 'homebridge';
import type { CameraConfig } from './settings.js';
import { MqttAction } from './settings.js';
export declare class FfmpegPlatform implements DynamicPlatformPlugin {
    private readonly log;
    private readonly api;
    private readonly config;
    private readonly go2rtc?;
    private readonly cameraConfigs;
    private readonly cachedAccessories;
    private readonly accessories;
    private readonly motionTimers;
    private readonly doorbellTimers;
    private readonly mqttActions;
    constructor(log: Logging, config: PlatformConfig, api: API);
    addMqttAction(topic: string, message: string, details: MqttAction): void;
    setupAccessory(accessory: PlatformAccessory, cameraConfig: CameraConfig): void;
    configureAccessory(accessory: PlatformAccessory): void;
    private doorbellHandler;
    private motionHandler;
    private httpHandler;
    didFinishLaunching(): void;
}
//# sourceMappingURL=platform.d.ts.map