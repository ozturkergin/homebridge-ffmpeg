# Homebridge Camera FFmpeg

[Homebridge](https://homebridge.io) Plugin Providing [FFmpeg](https://www.ffmpeg.org)-based Camera Support

- **Plugin ID:** `homebridge-camera-ffmpeg-ergin`
- **npm Package:** https://www.npmjs.com/package/homebridge-camera-ffmpeg-ergin
- **Author:** Ergin Ozturk
- **Version:** 1.1.2
- **Repository:** https://github.com/ozturkergin/homebridge-ffmpeg
- **Node.js Support:** `^22.12.0 || ^24 || ^26`
- **Homebridge Support:** `^1.9.0 || ^2.0.0`

This repository is a maintained, security-hardened fork of [@homebridge-plugins/homebridge-camera-ffmpeg](https://github.com/homebridge-plugins/homebridge-camera-ffmpeg) updated for modern Node.js versions (including Node.js v26), with built-in managed **`go2rtc` (v1.10.0)** support for Xiaomi Security 2K and other smart cameras, zero known dependency vulnerabilities, and hardened HTTP, prebuffer, UI, and logging handling.

## Installation

### Homebridge UI (Recommended)

1. Open **Homebridge Config UI X** and go to the **Plugins** tab.
2. Search for `homebridge-camera-ffmpeg-ergin`.
3. Click **Install** and restart Homebridge.

### Command Line (`npm` / `hb-service`)

If you are running Homebridge as a service (`hb-service`) on Raspberry Pi or Linux:

```bash
sudo hb-service add homebridge-camera-ffmpeg-ergin
```

Or install globally with `npm`:

```bash
sudo npm install -g homebridge-camera-ffmpeg-ergin
```

If `sudo npm` is not on your PATH (for example, Homebridge's bundled Node.js in `/opt/homebridge/bin`), install via `hb-shell`:

```bash
sudo hb-shell
npm install homebridge-camera-ffmpeg-ergin
exit
sudo hb-service restart
```

### Direct Git Install (Alternative)

```bash
sudo npm install -g git+https://github.com/ozturkergin/homebridge-ffmpeg.git
```

Or on Raspberry Pi / Linux using Homebridge's bundled `npm`:

```bash
sudo /opt/homebridge/bin/npm --prefix /var/lib/homebridge install https://github.com/ozturkergin/homebridge-ffmpeg.git
sudo hb-service restart
```

### Install from a Local Clone

```bash
git clone https://github.com/ozturkergin/homebridge-ffmpeg.git
cd homebridge-ffmpeg
npm install
npm run compile
npm pack
```

Then install the generated `.tgz` package into your Homebridge environment and restart Homebridge.

## Built-in `go2rtc` (Xiaomi Security 2K & Smart Cameras)

This plugin includes a **built-in managed [`go2rtc`](https://github.com/AlexxIT/go2rtc) (`v1.10.0`)** integration—no separate service or manual binary setup is needed. When enabled, the plugin automatically downloads the official `go2rtc` binary for your platform, verifies its SHA-256 checksum, persists `go2rtc.yaml` in your Homebridge storage directory, exposes RTSP strictly on `127.0.0.1` loopback, and stops cleanly when Homebridge shuts down.

### Quick Setup for Xiaomi Security 2K Cameras

1. **Enable built-in `go2rtc`** in Homebridge Config UI X (or `config.json`) and restart Homebridge:
   ```json
   {
     "platform": "Camera-ffmpeg",
     "go2rtc": {
       "enabled": true,
       "apiPort": 1984,
       "rtspPort": 8554,
       "localApi": false
     },
     "cameras": []
   }
   ```
2. **Pair your Xiaomi account once** via the built-in WebUI:
   - Open `http://<homebridge-ip>:1984` in your browser.
   - Click **Add → Xiaomi**, sign into your Xiaomi/Mi Home account (supports 2FA/captcha), select your Xiaomi 2K camera, and copy its generated `xiaomi://...` URL (or save it as a named stream such as `xiaomi_2k`).
   - Your Xiaomi session token is saved persistently in `<homebridgeStoragePath>/homebridge-camera-ffmpeg/go2rtc.yaml`.
3. **Add the camera in Homebridge** — no manual FFmpeg `source` flags required:
   ```json
   {
     "platform": "Camera-ffmpeg",
     "go2rtc": {
       "enabled": true
     },
     "cameras": [
       {
         "name": "Xiaomi 2K",
         "videoConfig": {
           "go2rtcSource": "xiaomi://1234567890:de@192.168.1.50?did=987654321&model=chuangmi.camera.ipc022&subtype=hd",
           "vcodec": "copy",
           "audio": true
         }
       }
     ]
   }
   ```
   *(If you saved the stream inside `go2rtc.yaml` via the WebUI, you can also just set `"go2rtcStream": "xiaomi_2k"` instead of `"go2rtcSource"`.)*

The plugin automatically wires:
- Video stream -> `-rtsp_transport tcp -i rtsp://127.0.0.1:8554/<stream>`
- Still snapshots -> `-i http://127.0.0.1:1984/api/frame.jpeg?src=<stream>`

*(Tip: Once pairing is complete, you can optionally set `"localApi": true` so the `go2rtc` WebUI only listens on `127.0.0.1`.)*

### `go2rtc` Configuration Options

- `go2rtc.enabled`: Enables the built-in `go2rtc` server on startup. (Default: `true`)
- `go2rtc.apiPort`: WebUI & local snapshot API port. (Default: `1984`)
- `go2rtc.rtspPort`: Loopback-only (`127.0.0.1`) RTSP bridge port. (Default: `8554`)
- `go2rtc.localApi`: Bind WebUI/API to `127.0.0.1` only. (Default: `false`)
- `go2rtc.binaryPath`: Optional path to an existing `go2rtc` binary.
- `go2rtc.configPath`: Optional path to `go2rtc.yaml`.
- `go2rtc.debug`: Forward `go2rtc` logs into Homebridge logs (URL credentials redacted). (Default: `false`)

## What Changed in 1.1.1

- Renamed package ID to `homebridge-camera-ffmpeg-ergin` so Homebridge UI treats it as a standalone plugin (no false update prompts against upstream `@homebridge-plugins/homebridge-camera-ffmpeg`) and updated author metadata & custom UI links.
- Added detailed `go2rtc` startup logs showing PID, detected LAN WebUI URL, API endpoint, API auth status, loopback RTSP URL, config file path, configured Xiaomi account IDs (tokens redacted), and active streams.

## What Changed in 1.1.0

- Added built-in managed `go2rtc` (`v1.10.0`) support with SHA-256 verified auto-download, persistent `go2rtc.yaml`, automatic stream registration, and Xiaomi Security 2K camera support in a single plugin install.

## What Changed in 1.0.0

- Added Node.js `v22.12+`, `v24`, and `v26` compatibility (`engines.node: "^22.12.0 || ^24 || ^26"`).
- Updated dependencies and resolved all reported `npm audit` vulnerabilities (0 vulnerabilities).
- Hardened the Homebridge custom UI against DOM XSS (`textContent` instead of `innerHTML`) and tabnabbing (`rel="noopener noreferrer"`).
- Hardened the HTTP automation server against malformed URL crashes (`URIError`) and reflected XSS (`Content-Type: application/json; charset=utf-8`, `X-Content-Type-Options: nosniff`), and added HTTP/MQTT error handlers.
- Restricted internal prebuffer TCP servers to `127.0.0.1` loopback and added MP4 atom length validation.
- Redacted embedded URL credentials (`rtsp://user:pass@...`, `https://user:pass@...`) in logged FFmpeg commands and fixed shutdown stream cleanup.
- Made the build script cross-platform (`shx` instead of `rsync`).

## Tested Configurations

Community-shared camera configurations are available on the original [Homebridge Camera FFmpeg configs site](https://homebridge-plugins.github.io/homebridge-camera-ffmpeg/configs/).

## Manual Configuration

### Most Important Parameters

- `platform`: _(Required)_ Must always be set to `Camera-ffmpeg`.
- `name`: _(Required)_ Set the camera name for display in the Home app.
- `source`: _(Required)_ FFmpeg options on where to find and how to decode your camera's video stream. The most basic form is `-i` followed by your camera's URL.
- `stillImageSource`: If your camera also provides a URL for a still image, that can be defined here with the same syntax as `source`. If not set, the plugin will grab one frame from `source`.

#### Config Example

```json
{
  "platform": "Camera-ffmpeg",
  "cameras": [
    {
      "name": "Camera Name",
      "videoConfig": {
        "source": "-i rtsp://username:password@example.com:554",
        "stillImageSource": "-i http://example.com/still_image.jpg",
        "maxStreams": 2,
        "maxWidth": 1280,
        "maxHeight": 720,
        "maxFPS": 30
      }
    }
  ]
}
```

### Optional Parameters

- `motion`: Exposes the motion sensor for this camera. This can be triggered with [dummy switches](https://homebridge-plugins.github.io/homebridge-camera-ffmpeg/automation/switch.html), [MQTT messages](https://homebridge-plugins.github.io/homebridge-camera-ffmpeg/automation/mqtt.html), or [via HTTP](https://homebridge-plugins.github.io/homebridge-camera-ffmpeg/automation/http.html), depending on what features are enabled in the config. (Default: `false`)
- `doorbell`: Exposes the doorbell device for this camera. This can be triggered with [dummy switches](https://homebridge-plugins.github.io/homebridge-camera-ffmpeg/automation/switch.html), [MQTT messages](https://homebridge-plugins.github.io/homebridge-camera-ffmpeg/automation/mqtt.html), or [via HTTP](https://homebridge-plugins.github.io/homebridge-camera-ffmpeg/automation/http.html), depending on what features are enabled in the config. (Default: `false`)
- `switches`: Enables dummy switches to trigger motion and/or doorbell, if either of those are enabled. When enabled there will be an additional switch that triggers the motion or doorbell event. (Default: `false`)
- `motionTimeout`: The number of seconds after triggering to reset the motion sensor. Set to 0 to disable resetting of motion trigger for MQTT or HTTP. (Default: `1`)
- `motionDoorbell`: Rings the doorbell when motion is activated. This allows for motion alerts to appear on Apple TVs. (Default: `false`)
- `manufacturer`: Set the manufacturer name for display in the Home app. (Default: `Homebridge`)
- `model`: Set the model for display in the Home app. (Default: `Camera FFmpeg`)
- `serialNumber`: Set the serial number for display in the Home app. (Default: `SerialNumber`)
- `firmwareRevision`: Set the firmware revision for display in the Home app. (Default: current plugin version)
- `unbridge`: Bridged cameras can cause slowdowns of the entire Homebridge instance. If unbridged, the camera will need to be added to HomeKit manually. (Default: `true`)

#### Config Example with Manufacturer and Model Set

```json
{
  "platform": "Camera-ffmpeg",
  "cameras": [
    {
      "name": "Camera Name",
      "manufacturer": "ACME, Inc.",
      "model": "ABC-123",
      "serialNumber": "1234567890",
      "firmwareRevision": "1.0",
      "videoConfig": {
        "source": "-i rtsp://username:password@example.com:554",
        "stillImageSource": "-i http://example.com/still_image.jpg",
        "maxStreams": 2,
        "maxWidth": 1280,
        "maxHeight": 720,
        "maxFPS": 30
      }
    }
  ]
}
```

### Optional videoConfig Parameters

- `returnAudioTarget`: _(EXPERIMENTAL - WIP)_ The FFmpeg output command for directing audio back to a two-way capable camera.
- `maxStreams`: The maximum number of streams that will be allowed at once to this camera. (Default: `2`)
- `maxWidth`: The maximum width used for video streamed to HomeKit. If set to 0, the resolution of the source is used. If not set, will use any size HomeKit requests.
- `maxHeight`: The maximum height used for video streamed to HomeKit. If set to 0, the resolution of the source is used. If not set, will use any size HomeKit requests.
- `maxFPS`: The maximum frame rate used for video streamed to HomeKit. If set to 0, the framerate of the source is used. If not set, will use any frame rate HomeKit requests.
- `maxBitrate`: The maximum bitrate used for video streamed to HomeKit, in kbit/s. If not set, will use any bitrate HomeKit requests.
- `forceMax`: If set, the settings requested by HomeKit will be overridden with any 'maximum' values defined in this config. (Default: `false`)
- `vcodec`: Set the codec used for encoding video sent to HomeKit, must be H.264-based. You can change to a hardware accelerated video codec with this option, if one is available. (Default: `libx264`)
- `audio`: Enables audio streaming from camera. (Default: `false`)
- `packetSize`: If audio or video is choppy try a smaller value, should be set to a multiple of 188. (Default: `1316`)
- `mapvideo`: Selects the stream used for video. (Default: FFmpeg [automatically selects](https://ffmpeg.org/ffmpeg.html#Automatic-stream-selection) a video stream)
- `mapaudio`: Selects the stream used for audio. (Default: FFmpeg [automatically selects](https://ffmpeg.org/ffmpeg.html#Automatic-stream-selection) an audio stream)
- `videoFilter`: Comma-delimited list of additional video filters for FFmpeg to run on the video. If 'none' is included, the default video filters are disabled.
- `encoderOptions`: Options to be passed to the video encoder. (Default: `-preset ultrafast -tune zerolatency` if using libx264)
- `debug`: Includes debugging output from the main FFmpeg process in the Homebridge log. (Default: `false`)
- `debugReturn`: Includes debugging output from the FFmpeg used for return audio in the Homebridge log. (Default: `false`)

#### More Complicated Example

```json
{
  "platform": "Camera-ffmpeg",
  "cameras": [
    {
      "name": "Camera Name",
      "videoConfig": {
        "source": "-i rtsp://myfancy_rtsp_stream",
        "stillImageSource": "-i http://faster_still_image_grab_url/this_is_optional.jpg",
        "maxStreams": 2,
        "maxWidth": 1280,
        "maxHeight": 720,
        "maxFPS": 30,
        "maxBitrate": 200,
        "vcodec": "h264_omx",
        "audio": false,
        "packetSize": 188,
        "debug": true
      }
    }
  ]
}
```

### Camera MQTT Parameters

- `motionTopic`: The MQTT topic to watch for motion alerts.
- `motionMessage`: The message to watch for to trigger motion alerts. Will use the name of the camera if blank.
- `motionResetTopic`: The MQTT topic to watch for motion resets.
- `motionResetMessage`: The message to watch for to trigger motion resets. Will use the name of the camera if blank.
- `doorbellTopic`: The MQTT topic to watch for doorbell alerts.
- `doorbellMessage`: The message to watch for to trigger doorbell alerts. Will use the name of the camera if blank.

#### Camera MQTT Example

```json
{
  "platform": "Camera-ffmpeg",
  "cameras": [
    {
      "name": "Camera Name",
      "videoConfig": {
        "source": "-i rtsp://myfancy_rtsp_stream"
      },
      "mqtt": {
        "motionTopic": "home/camera",
        "motionMessage": "ON",
        "motionResetTopic": "home/camera",
        "motionResetMessage": "OFF",
        "doorbellTopic": "home/doorbell",
        "doorbellMessage": "ON"
      }
    }
  ]
}
```

### Automation Parameters

- `mqtt`: Defines the hostname or IP of the MQTT broker to connect to for MQTT-based automation. If not set, MQTT support is not started.
- `portmqtt`: The port of the MQTT broker. (Default: `1883`)
- `tlsmqtt`: Use TLS to connect to the MQTT broker. (Default: `false`)
- `usermqtt`: The username used to connect to your MQTT broker. If not set, no authentication is used.
- `passmqtt`: The password used to connect to your MQTT broker. If not set, no authentication is used.
- `porthttp`: The port to listen on for HTTP-based automation. If not set, HTTP support is not started.
- `localhttp`: Only allow HTTP calls from localhost. Useful if using helper plugins that translate to HTTP. (Default: `false`)

#### Automation Example

```json
{
  "platform": "Camera-ffmpeg",
  "mqtt": "127.0.0.1",
  "porthttp": 8080,
  "cameras": []
}
```

### Rarely Needed Parameters

- `videoProcessor`: Defines which video processor is used to decode and encode videos, must take the same parameters as FFmpeg. Common uses would be `avconv` or the path to a custom-compiled version of FFmpeg. If not set, will use the included version of FFmpeg, or the version of FFmpeg installed on the system if no included version is available.

#### Rare Option Example

```json
{
  "platform": "Camera-ffmpeg",
  "videoProcessor": "/usr/bin/ffmpeg",
  "cameras": []
}
```

## Credits & Acknowledgements

Special thanks to the original [homebridge-plugins/homebridge-camera-ffmpeg](https://github.com/homebridge-plugins/homebridge-camera-ffmpeg) repository and all of its contributors for their work and dedication—especially [Khaos Tian](https://github.com/KhaosT), [Sunoo](https://github.com/Sunoo), and the [Homebridge](https://github.com/homebridge) community—whose efforts made this plugin possible.

## License

See [LICENSE](./LICENSE) for license details.
