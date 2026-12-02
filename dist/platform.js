import http from 'node:http';
import { CharacteristicEventTypes } from 'homebridge';
import mqtt from 'mqtt';
import { Logger } from './logger.js';
import { StreamingDelegate } from './streamingDelegate.js';
import { PLUGIN_NAME, PLATFORM_NAME, getVersion } from './settings.js';
const version = getVersion();
export class FfmpegPlatform {
    log;
    api;
    config;
    cameraConfigs = new Map();
    cachedAccessories = [];
    accessories = [];
    motionTimers = new Map();
    doorbellTimers = new Map();
    mqttActions = new Map();
    constructor(log, config, api) {
        this.log = new Logger(log);
        this.api = api;
        this.config = config;
        this.config.cameras?.forEach((cameraConfig) => {
            let error = false;
            if (!cameraConfig.name) {
                this.log.error('One of your cameras has no name configured. This camera will be skipped.');
                cameraConfig.name = `Camera ${this.cameraConfigs.size + 1}`;
                error = false;
            }
            if (!cameraConfig.videoConfig) {
                this.log.error('The videoConfig section is missing from the config. This camera will be skipped.', cameraConfig.name);
                error = true;
            }
            else {
                if (!cameraConfig.videoConfig.source) {
                    this.log.error('There is no source configured for this camera. This camera will be skipped.', cameraConfig.name);
                    error = true;
                }
                else {
                    const sourceArgs = cameraConfig.videoConfig.source.split(/\s+/);
                    if (!sourceArgs.includes('-i')) {
                        this.log.warn('The source for this camera is missing "-i", it is likely misconfigured.', cameraConfig.name);
                    }
                }
                if (cameraConfig.videoConfig.stillImageSource) {
                    const stillArgs = cameraConfig.videoConfig.stillImageSource.split(/\s+/);
                    if (!stillArgs.includes('-i')) {
                        this.log.warn('The stillImageSource for this camera is missing "-i", it is likely misconfigured.', cameraConfig.name);
                    }
                }
                if (cameraConfig.videoConfig.vcodec === 'copy' && cameraConfig.videoConfig.videoFilter) {
                    this.log.warn('A videoFilter is defined, but the copy vcodec is being used. This will be ignored.', cameraConfig.name);
                }
            }
            if (!error) {
                const uuid = this.api.hap.uuid.generate(cameraConfig.name ?? `Camera ${this.cameraConfigs.size + 1}`);
                if (this.cameraConfigs.has(uuid)) {
                    // Camera names must be unique
                    this.log.warn('Multiple cameras are configured with this name. Duplicate cameras will be skipped.', cameraConfig.name);
                }
                else {
                    this.cameraConfigs.set(uuid, cameraConfig);
                }
            }
        });
        api.on("didFinishLaunching" /* APIEvent.DID_FINISH_LAUNCHING */, this.didFinishLaunching.bind(this));
    }
    addMqttAction(topic, message, details) {
        const messageMap = this.mqttActions.get(topic) || new Map();
        const actionArray = messageMap.get(message) || [];
        actionArray.push(details);
        messageMap.set(message, actionArray);
        this.mqttActions.set(topic, messageMap);
    }
    setupAccessory(accessory, cameraConfig) {
        accessory.on("identify" /* PlatformAccessoryEvent.IDENTIFY */, () => {
            this.log.info('Identify requested.', accessory.displayName);
        });
        const accInfo = accessory.getService(this.api.hap.Service.AccessoryInformation);
        if (accInfo) {
            accInfo.setCharacteristic(this.api.hap.Characteristic.Manufacturer, cameraConfig.manufacturer || 'Homebridge');
            accInfo.setCharacteristic(this.api.hap.Characteristic.Model, cameraConfig.model || 'Camera FFmpeg');
            accInfo.setCharacteristic(this.api.hap.Characteristic.SerialNumber, cameraConfig.serialNumber || 'SerialNumber');
            accInfo.setCharacteristic(this.api.hap.Characteristic.FirmwareRevision, cameraConfig.firmwareRevision || version);
        }
        const motionSensor = accessory.getService(this.api.hap.Service.MotionSensor);
        const doorbell = accessory.getService(this.api.hap.Service.Doorbell);
        const doorbellTrigger = accessory.getServiceById(this.api.hap.Service.Switch, 'DoorbellTrigger');
        const motionTrigger = accessory.getServiceById(this.api.hap.Service.Switch, 'MotionTrigger');
        const doorbellSwitch = accessory.getServiceById(this.api.hap.Service.StatelessProgrammableSwitch, 'DoorbellSwitch');
        if (motionSensor) {
            accessory.removeService(motionSensor);
        }
        if (doorbell) {
            accessory.removeService(doorbell);
        }
        if (doorbellTrigger) {
            accessory.removeService(doorbellTrigger);
        }
        if (motionTrigger) {
            accessory.removeService(motionTrigger);
        }
        if (doorbellSwitch) {
            accessory.removeService(doorbellSwitch);
        }
        const delegate = new StreamingDelegate(this.log, cameraConfig, this.api, this.api.hap, accessory, this.config.videoProcessor);
        accessory.configureController(delegate.controller);
        if (cameraConfig.videoConfig?.prebuffer) {
            this.log.debug('Start prebuffering...', cameraConfig.name);
            if (delegate.recordingDelegate) {
                delegate.recordingDelegate.startPreBuffer();
            }
        }
        // add motion sensor after accessory.configureController. Secure Video creates it own linked motion service
        if (cameraConfig.motion) {
            this.log.debug('add motion stuff', cameraConfig.name);
            const motionSensor = new this.api.hap.Service.MotionSensor(cameraConfig.name);
            if (!accessory.getService(this.api.hap.Service.MotionSensor)) {
                accessory.addService(motionSensor);
            }
            else {
                this.log.debug('found motion sensor service', cameraConfig.name);
            }
            if (cameraConfig.switches) {
                const motionTrigger = new this.api.hap.Service.Switch(`${cameraConfig.name} Motion Trigger`, 'MotionTrigger');
                motionTrigger
                    .getCharacteristic(this.api.hap.Characteristic.On)
                    .on(CharacteristicEventTypes.SET, (state, callback) => {
                    this.motionHandler(accessory, state, 1);
                    callback();
                });
                accessory.addService(motionTrigger);
            }
        }
        // add doorbell  after accessory.configureController. Secure Video creates it own linked doorbell service
        if (cameraConfig.doorbell) {
            const doorbell = new this.api.hap.Service.Doorbell(`${cameraConfig.name} Doorbell`);
            if (!accessory.getService(this.api.hap.Service.Doorbell)) {
                accessory.addService(doorbell);
            }
            else {
                this.log.debug('found doorbell sensor service', cameraConfig.name);
            }
            if (cameraConfig.switches) {
                const doorbellTrigger = new this.api.hap.Service.Switch(`${cameraConfig.name} Doorbell Trigger`, 'DoorbellTrigger');
                doorbellTrigger
                    .getCharacteristic(this.api.hap.Characteristic.On)
                    .on(CharacteristicEventTypes.SET, (state, callback) => {
                    this.doorbellHandler(accessory, state);
                    callback();
                });
                accessory.addService(doorbellTrigger);
            }
        }
        /*
        for (let rtp of delegate.controller.streamManagements) {
          this.log.debug("StreamMngt: "+rtp.getService().getCharacteristic(this.api.hap.Characteristic.Active).value.toString());
        }
        this.log.debug("recMngt:"+ accessory.getService(this.api.hap.Service.CameraRecordingManagement).getCharacteristic(this.api.hap.Characteristic.Active).value.toString());
    */
        if (this.config.mqtt) {
            if (cameraConfig.mqtt) {
                if (cameraConfig.mqtt.motionTopic) {
                    this.addMqttAction(cameraConfig.mqtt.motionTopic, cameraConfig.mqtt.motionMessage || cameraConfig.name, { accessory, active: true, doorbell: false });
                }
                if (cameraConfig.mqtt.motionResetTopic) {
                    this.addMqttAction(cameraConfig.mqtt.motionResetTopic, cameraConfig.mqtt.motionResetMessage || cameraConfig.name, { accessory, active: false, doorbell: false });
                }
                if (cameraConfig.mqtt.doorbellTopic) {
                    this.addMqttAction(cameraConfig.mqtt.doorbellTopic, cameraConfig.mqtt.doorbellMessage || cameraConfig.name, { accessory, active: true, doorbell: true });
                }
            }
        }
    }
    configureAccessory(accessory) {
        this.log.info('Configuring cached bridged accessory...', accessory.displayName);
        const cameraConfig = this.cameraConfigs.get(accessory.UUID);
        if (cameraConfig) {
            this.setupAccessory(accessory, cameraConfig);
        }
        this.cachedAccessories.push(accessory);
    }
    doorbellHandler(accessory, active = true) {
        const doorbell = accessory.getService(this.api.hap.Service.Doorbell);
        if (doorbell) {
            this.log.debug(`Switch doorbell ${active ? 'on.' : 'off.'}`, accessory.displayName);
            const timeout = this.doorbellTimers.get(accessory.UUID);
            if (timeout) {
                clearTimeout(timeout);
                this.doorbellTimers.delete(accessory.UUID);
            }
            const doorbellTrigger = accessory.getServiceById(this.api.hap.Service.Switch, 'DoorbellTrigger');
            if (active) {
                doorbell.updateCharacteristic(this.api.hap.Characteristic.ProgrammableSwitchEvent, this.api.hap.Characteristic.ProgrammableSwitchEvent.SINGLE_PRESS);
                if (doorbellTrigger) {
                    doorbellTrigger.updateCharacteristic(this.api.hap.Characteristic.On, true);
                    let timeoutConfig = this.cameraConfigs.get(accessory.UUID)?.motionTimeout;
                    timeoutConfig = timeoutConfig && timeoutConfig > 0 ? timeoutConfig : 1;
                    const timer = setTimeout(() => {
                        this.log.debug('Doorbell handler timeout.', accessory.displayName);
                        this.doorbellTimers.delete(accessory.UUID);
                        doorbellTrigger.updateCharacteristic(this.api.hap.Characteristic.On, false);
                    }, timeoutConfig * 1000);
                    this.doorbellTimers.set(accessory.UUID, timer);
                }
                return {
                    error: false,
                    message: 'Doorbell switched on.',
                };
            }
            else {
                if (doorbellTrigger) {
                    doorbellTrigger.updateCharacteristic(this.api.hap.Characteristic.On, false);
                }
                return {
                    error: false,
                    message: 'Doorbell switched off.',
                };
            }
        }
        else {
            return {
                error: true,
                message: 'Doorbell is not enabled for this camera.',
            };
        }
    }
    motionHandler(accessory, active = true, minimumTimeout = 0) {
        const motionSensor = accessory.getService(this.api.hap.Service.MotionSensor);
        if (motionSensor) {
            this.log.debug(`Switch motion detect ${active ? 'on.' : 'off.'}`, accessory.displayName);
            const timeout = this.motionTimers.get(accessory.UUID);
            if (timeout) {
                clearTimeout(timeout);
                this.motionTimers.delete(accessory.UUID);
            }
            const motionTrigger = accessory.getServiceById(this.api.hap.Service.Switch, 'MotionTrigger');
            const config = this.cameraConfigs.get(accessory.UUID);
            if (active) {
                motionSensor.updateCharacteristic(this.api.hap.Characteristic.MotionDetected, true);
                if (motionTrigger) {
                    motionTrigger.updateCharacteristic(this.api.hap.Characteristic.On, true);
                }
                if (!timeout && config?.motionDoorbell) {
                    this.doorbellHandler(accessory, true);
                }
                let timeoutConfig = config?.motionTimeout ?? 1;
                if (timeoutConfig < minimumTimeout) {
                    timeoutConfig = minimumTimeout;
                }
                if (timeoutConfig > 0) {
                    const timer = setTimeout(() => {
                        this.log.debug('Motion handler timeout.', accessory.displayName);
                        this.motionTimers.delete(accessory.UUID);
                        motionSensor.updateCharacteristic(this.api.hap.Characteristic.MotionDetected, false);
                        if (motionTrigger) {
                            motionTrigger.updateCharacteristic(this.api.hap.Characteristic.On, false);
                        }
                    }, timeoutConfig * 1000);
                    this.motionTimers.set(accessory.UUID, timer);
                }
                return {
                    error: false,
                    message: 'Motion switched on.',
                    cooldownActive: !!timeout,
                };
            }
            else {
                motionSensor.updateCharacteristic(this.api.hap.Characteristic.MotionDetected, false);
                if (motionTrigger) {
                    motionTrigger.updateCharacteristic(this.api.hap.Characteristic.On, false);
                }
                if (config?.motionDoorbell) {
                    this.doorbellHandler(accessory, false);
                }
                return {
                    error: false,
                    message: 'Motion switched off.',
                };
            }
        }
        else {
            return {
                error: true,
                message: 'Motion is not enabled for this camera.',
            };
        }
    }
    httpHandler(fullpath, name) {
        const accessory = this.accessories.find((curAcc) => {
            return curAcc.displayName === name;
        });
        if (accessory) {
            const path = fullpath.split('/').filter(value => value.length > 0);
            switch (path[0]) {
                case 'motion':
                    return this.motionHandler(accessory, path[1] !== 'reset');
                    break;
                case 'doorbell':
                    return this.doorbellHandler(accessory);
                    break;
                default:
                    return {
                        error: true,
                        message: `First directory level must be "motion" or "doorbell", got "${path[0]}".`,
                    };
            }
        }
        else {
            return {
                error: true,
                message: `Camera "${name}" not found.`,
            };
        }
    }
    didFinishLaunching() {
        for (const [uuid, cameraConfig] of this.cameraConfigs) {
            const name = cameraConfig.name || `Camera ${this.cameraConfigs.size + 1}`;
            const cachedAccessory = this.cachedAccessories.find((curAcc) => curAcc.UUID === uuid);
            if (!cachedAccessory) {
                const accessory = new this.api.platformAccessory(name, uuid);
                this.log.info('Configuring bridged accessory...', accessory.displayName);
                this.setupAccessory(accessory, cameraConfig);
                this.api.publishExternalAccessories(PLUGIN_NAME, [accessory]);
                this.accessories.push(accessory);
            }
            else {
                this.accessories.push(cachedAccessory);
            }
        }
        if (this.config.mqtt) {
            const portmqtt = this.config.portmqtt || '1883';
            this.log.info('Setting up MQTT connection...');
            const client = mqtt.connect(`${(this.config.tlsmqtt ? 'mqtts://' : 'mqtt://') + this.config.mqtt}:${portmqtt}`, {
                username: this.config.usermqtt,
                password: this.config.passmqtt,
            });
            client.on('error', (error) => {
                this.log.error(`MQTT error: ${error.message}`);
            });
            client.on('connect', () => {
                this.log.info('MQTT connected.');
                for (const [topic] of this.mqttActions) {
                    this.log.debug(`Subscribing to MQTT topic: ${topic}`);
                    client.subscribe(topic);
                }
            });
            client.on('message', (topic, message) => {
                const messageMap = this.mqttActions.get(topic);
                if (messageMap) {
                    const actionArray = messageMap.get(message.toString());
                    if (actionArray) {
                        for (const action of actionArray) {
                            if (action.doorbell) {
                                this.doorbellHandler(action.accessory, action.active);
                            }
                            else {
                                this.motionHandler(action.accessory, action.active);
                            }
                        }
                    }
                }
            });
        }
        if (this.config.porthttp) {
            this.log.info(`Setting up ${this.config.localhttp ? 'localhost-only ' : ''}HTTP server on port ${this.config.porthttp}...`);
            const server = http.createServer();
            const hostname = this.config.localhttp ? 'localhost' : undefined;
            server.on('error', (error) => {
                this.log.error(`HTTP server error: ${error.message}`);
            });
            server.listen(this.config.porthttp, hostname);
            server.on('request', (request, response) => {
                let results = {
                    error: true,
                    message: 'Malformed URL.',
                };
                if (request.url) {
                    const spliturl = request.url.split('?');
                    if (spliturl.length === 2) {
                        try {
                            const name = decodeURIComponent(spliturl[1]).split('=')[0];
                            results = this.httpHandler(spliturl[0], name);
                        }
                        catch {
                            results = {
                                error: true,
                                message: 'Malformed URL.',
                            };
                        }
                    }
                }
                response.writeHead(results.error ? 500 : 200, {
                    'Content-Type': 'application/json; charset=utf-8',
                    'X-Content-Type-Options': 'nosniff',
                });
                response.write(JSON.stringify(results));
                response.end();
            });
        }
        this.cachedAccessories.forEach((accessory) => {
            const cameraConfig = this.cameraConfigs.get(accessory.UUID);
            if (!cameraConfig) {
                this.log.info('Removing bridged accessory...', accessory.displayName);
                this.api.unregisterPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, [accessory]);
            }
        });
    }
}
//# sourceMappingURL=platform.js.map