import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

import type { API, Logging, PlatformConfig } from 'homebridge'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Go2RtcManager, isGo2RtcSourceUrl, resolveGo2RtcAsset, sanitizeStreamName, verifySha256 } from './go2rtc.js'
import type { Logger } from './logger.js'
import { FfmpegPlatform } from './platform.js'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'hb-ffmpeg-go2rtc-'))
  tempDirs.push(dir)
  return dir
}

function makeMockLogger(): Logger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    success: vi.fn(),
  } as unknown as Logger
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('go2rtc helpers', () => {
  it('resolves official v1.10.0 assets for common platforms', () => {
    expect(resolveGo2RtcAsset('linux', 'arm64').filename).toBe('go2rtc_linux_arm64')
    expect(resolveGo2RtcAsset('linux', 'arm', '7').filename).toBe('go2rtc_linux_arm')
    expect(resolveGo2RtcAsset('linux', 'arm', '6').filename).toBe('go2rtc_linux_armv6')
    expect(resolveGo2RtcAsset('linux', 'x64').filename).toBe('go2rtc_linux_amd64')
    expect(resolveGo2RtcAsset('darwin', 'arm64').filename).toBe('go2rtc_darwin_arm64.tar.gz')
    expect(resolveGo2RtcAsset('win32', 'x64').filename).toBe('go2rtc_win64.zip')
    expect(() => resolveGo2RtcAsset('sunos', 'sparc')).toThrow(/Unsupported platform\/architecture/)
  })

  it('sanitizes camera names into valid go2rtc stream names', () => {
    expect(sanitizeStreamName('Xiaomi 2K Living Room')).toBe('xiaomi_2k_living_room')
    expect(sanitizeStreamName('  Front-Door.Cam  ')).toBe('front-door.cam')
    expect(sanitizeStreamName('***')).toBe('camera')
  })

  it('distinguishes go2rtc source URLs from plain stream names', () => {
    expect(isGo2RtcSourceUrl('xiaomi://12345:de@192.168.1.50?did=99&model=isa.camera.hlc7')).toBe(true)
    expect(isGo2RtcSourceUrl('rtsp://192.168.1.50/stream')).toBe(true)
    expect(isGo2RtcSourceUrl('ffmpeg:rtsp://192.168.1.50/stream#video=h264')).toBe(true)
    expect(isGo2RtcSourceUrl('xiaomi_2k')).toBe(false)
  })

  it('verifies SHA-256 checksums accurately', () => {
    const data = Buffer.from('go2rtc-test-binary')
    const validHash = createHash('sha256').update(data).digest('hex')
    expect(verifySha256(data, validHash)).toBe(true)
    expect(verifySha256(data, '0'.repeat(64))).toBe(false)
  })
})

describe('Go2RtcManager', () => {
  it('creates initial go2rtc.yaml with loopback RTSP and preserves existing files', () => {
    const storageDir = makeTempDir()
    const log = makeMockLogger()
    const manager = new Go2RtcManager(log, storageDir, { apiPort: 1985, rtspPort: 8555, localApi: true })

    manager.ensureConfigFile()
    const content = readFileSync(manager.getConfigPath(), 'utf8')
    expect(content).toContain('listen: "127.0.0.1:1985"')
    expect(content).toContain('listen: "127.0.0.1:8555"')

    // Simulate Xiaomi credentials persisted via WebUI
    const customYaml = `${content}xiaomi:\n  123456: "V1:secret_token"\n`
    writeFileSync(manager.getConfigPath(), customYaml, 'utf8')

    // Calling ensureConfigFile again must not overwrite existing config
    manager.ensureConfigFile()
    expect(readFileSync(manager.getConfigPath(), 'utf8')).toBe(customYaml)
  })

  it('registers streams via go2rtc REST API and redacts credentials in logs', async () => {
    const received: Array<{ method?: string, url?: string }> = []
    const server = http.createServer((req, res) => {
      received.push({ method: req.method, url: req.url })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end('{}')
    })

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    try {
      const storageDir = makeTempDir()
      const log = makeMockLogger()
      const manager = new Go2RtcManager(log, storageDir, { apiPort: port, rtspPort: 8554 })

      const ready = await manager.waitUntilReady(3000)
      expect(ready).toBe(true)

      const secretUrl = 'xiaomi://123456:de@192.168.1.50?did=999&model=chuangmi.camera.ipc022'
      manager.addStream('xiaomi_2k', secretUrl)
      await manager.registerAllStreams()

      const putReq = received.find(r => r.method === 'PUT')
      expect(putReq?.url).toBe(`/api/streams?name=xiaomi_2k&src=${encodeURIComponent(secretUrl)}`)
      expect(log.info).toHaveBeenCalledWith(
        expect.stringContaining('xiaomi://***:***@192.168.1.50'),
        'go2rtc',
      )
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  })

  it('auto-populates camera source and stillImageSource when go2rtcSource is configured in FfmpegPlatform', () => {
    const storageDir = makeTempDir()
    const mockLogging: Logging = Object.assign(vi.fn(), {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
      success: vi.fn(),
      log: vi.fn(),
      prefix: 'test',
    }) as unknown as Logging

    const mockApi: API = {
      on: vi.fn(),
      user: { storagePath: () => storageDir },
      hap: {
        uuid: { generate: (s: string) => `uuid-${s}` },
      },
    } as unknown as API

    const config: PlatformConfig = {
      platform: 'Camera-ffmpeg',
      go2rtc: { apiPort: 1990, rtspPort: 8560 },
      cameras: [
        {
          name: 'Xiaomi 2K',
          videoConfig: {
            go2rtcSource: 'xiaomi://123456:de@192.168.1.50?did=999&model=chuangmi.camera.ipc022&subtype=hd',
          },
        },
      ],
    }

    new FfmpegPlatform(mockLogging, config, mockApi)

    expect(config.cameras[0].videoConfig.source).toBe('-rtsp_transport tcp -i rtsp://127.0.0.1:8560/xiaomi_2k')
    expect(config.cameras[0].videoConfig.stillImageSource).toBe('-i http://127.0.0.1:1990/api/frame.jpeg?src=xiaomi_2k')
  })
})
