import type { ChildProcess } from 'node:child_process'

import type { Logger } from './logger.js'
import type { Go2RtcConfig } from './settings.js'

import { Buffer } from 'node:buffer'
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process, { env, platform as processPlatform } from 'node:process'
import readline from 'node:readline'
import { promisify } from 'node:util'

import { redactCredentials } from './settings.js'

const execFileAsync = promisify(execFile)

export const GO2RTC_VERSION = 'v1.10.0'
export const DEFAULT_GO2RTC_API_PORT = 1984
export const DEFAULT_GO2RTC_RTSP_PORT = 8554
const GO2RTC_DOWNLOAD_BASE = `https://github.com/AlexxIT/go2rtc/releases/download/${GO2RTC_VERSION}`

export interface Go2RtcAsset {
  filename: string
  sha256: string
  archive: 'none' | 'tar.gz' | 'zip'
  binaryName: string
}

const GO2RTC_ASSETS: Record<string, Go2RtcAsset> = {
  'linux-x64': {
    filename: 'go2rtc_linux_amd64',
    sha256: '4446615151954aa0dd107f69f93cbc643058d891c685c02ac93c385c67c5b922',
    archive: 'none',
    binaryName: 'go2rtc',
  },
  'linux-arm64': {
    filename: 'go2rtc_linux_arm64',
    sha256: '60cf1bd3fa7fe6fbcbcba94fc61fc628a7576b14e4b485609b68160c86900b58',
    archive: 'none',
    binaryName: 'go2rtc',
  },
  'linux-arm': {
    filename: 'go2rtc_linux_arm',
    sha256: '6f30661c9f310cf84265a534dbd945394f4a70f82aba098a09850f4fa215bc91',
    archive: 'none',
    binaryName: 'go2rtc',
  },
  'linux-armv6': {
    filename: 'go2rtc_linux_armv6',
    sha256: '2602c5e27bb81a9302d66ec3c8ff3f699e00a0dd106502f84404689c1c17b5fa',
    archive: 'none',
    binaryName: 'go2rtc',
  },
  'linux-ia32': {
    filename: 'go2rtc_linux_i386',
    sha256: '470a0398dc0787bc91016bfb132a5813d1ab8523d5e155565cfdbf72625ae07f',
    archive: 'none',
    binaryName: 'go2rtc',
  },
  'linux-mipsel': {
    filename: 'go2rtc_linux_mipsel',
    sha256: 'b5cea8d276f1e5118e0661d5d600c8512dc7238a69e06a15c31469ca6c43b3ac',
    archive: 'none',
    binaryName: 'go2rtc',
  },
  'linux-riscv64': {
    filename: 'go2rtc_linux_riscv64.tar.gz',
    sha256: '7ae0630d66d249ffaa3758cdc101459c0761c88083af9ca5068bbc48025d30a6',
    archive: 'tar.gz',
    binaryName: 'go2rtc',
  },
  'darwin-x64': {
    filename: 'go2rtc_darwin_amd64.tar.gz',
    sha256: 'a3beaa83b66c66f53e8558e345928486bc44c211723be4933db7606d36480d59',
    archive: 'tar.gz',
    binaryName: 'go2rtc',
  },
  'darwin-arm64': {
    filename: 'go2rtc_darwin_arm64.tar.gz',
    sha256: '637090072bef360f373de716e5db8764f609282b871e2efaf942d2e5504fac2b',
    archive: 'tar.gz',
    binaryName: 'go2rtc',
  },
  'freebsd-x64': {
    filename: 'go2rtc_freebsd_amd64.tar.gz',
    sha256: 'f6d2ea644553d7e74602df68e9448eff0c64cf755a1bbf6c666e2307199d2d47',
    archive: 'tar.gz',
    binaryName: 'go2rtc',
  },
  'freebsd-arm64': {
    filename: 'go2rtc_freebsd_arm64.tar.gz',
    sha256: '3410072633056638e1244a46475586b86a722e3eb061c47396ccf7e6a887190f',
    archive: 'tar.gz',
    binaryName: 'go2rtc',
  },
  'freebsd-riscv64': {
    filename: 'go2rtc_freebsd_riscv64.tar.gz',
    sha256: 'f45c78de252398e19ed4fe4a72e3423368701e91c9d3ff4c88820acefb5aa7bc',
    archive: 'tar.gz',
    binaryName: 'go2rtc',
  },
  'win32-x64': {
    filename: 'go2rtc_win64.zip',
    sha256: '59a5db8a77f6c364ec0ff604d42d3bc39455d7bdde344569753d62750bd20a8b',
    archive: 'zip',
    binaryName: 'go2rtc.exe',
  },
  'win32-ia32': {
    filename: 'go2rtc_win32.zip',
    sha256: 'dbb22e172b73b9b4d772294eaf7a94ca05f3429460b65515917d8207ec05634c',
    archive: 'zip',
    binaryName: 'go2rtc.exe',
  },
  'win32-arm64': {
    filename: 'go2rtc_win_arm64.zip',
    sha256: '0e5daf970a17f146e8a5a31466e06e47f7d3f63a09bb5b1caf2a8427b0c2f911',
    archive: 'zip',
    binaryName: 'go2rtc.exe',
  },
}

export function resolveGo2RtcAsset(
  platform: string = os.platform(),
  arch: string = os.arch(),
  armVersion?: string,
): Go2RtcAsset {
  let key = `${platform}-${arch}`
  if (platform === 'linux' && arch === 'arm') {
    const effectiveArmVersion = armVersion ?? String((process.config?.variables as Record<string, unknown> | undefined)?.arm_version ?? '')
    if (effectiveArmVersion === '6') {
      key = 'linux-armv6'
    }
  }
  const asset = GO2RTC_ASSETS[key]
  if (!asset) {
    throw new Error(`Unsupported platform/architecture for automatic go2rtc download: ${key}. Set go2rtc.binaryPath manually.`)
  }
  return asset
}

export function sanitizeStreamName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return cleaned || 'camera'
}

export function isGo2RtcSourceUrl(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value.trim())
}

export function verifySha256(data: Buffer, expectedSha256: string): boolean {
  const actual = createHash('sha256').update(data).digest('hex')
  return actual.toLowerCase() === expectedSha256.toLowerCase()
}

export function getLocalIpAddress(): string {
  const interfaces = os.networkInterfaces()
  for (const entries of Object.values(interfaces)) {
    if (!entries) {
      continue
    }
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        return entry.address
      }
    }
  }
  return '127.0.0.1'
}

export interface Go2RtcConfigSummary {
  apiAuthConfigured: boolean
  xiaomiAccountIds: string[]
}

export function inspectGo2RtcConfig(configPath: string): Go2RtcConfigSummary {
  const summary: Go2RtcConfigSummary = {
    apiAuthConfigured: false,
    xiaomiAccountIds: [],
  }
  if (!existsSync(configPath)) {
    return summary
  }
  try {
    const lines = readFileSync(configPath, 'utf8').split(/\r?\n/)
    let currentSection = ''
    for (const rawLine of lines) {
      const line = rawLine.replace(/#.*$/, '')
      if (!line.trim()) {
        continue
      }
      const topLevel = /^([\w-]+)\s*:/.exec(line)
      if (topLevel) {
        currentSection = topLevel[1].toLowerCase()
        continue
      }
      if (currentSection === 'api') {
        if (/^\s+(?:username|password)\s*:\s*\S+/.test(line)) {
          summary.apiAuthConfigured = true
        }
      } else if (currentSection === 'xiaomi') {
        const acctMatch = /^\s+["']?([^"':\s]+)["']?\s*:\s*\S+/.exec(line)
        if (acctMatch) {
          summary.xiaomiAccountIds.push(acctMatch[1])
        }
      }
    }
  } catch {
    // Ignore unreadable config file during summary inspection
  }
  return summary
}

export class Go2RtcManager {
  private readonly log: Logger
  private readonly config: Go2RtcConfig
  private readonly dataDir: string
  private readonly apiPort: number
  private readonly rtspPort: number
  private readonly localApi: boolean
  private readonly configPath: string
  private readonly streams: Map<string, string> = new Map()
  private process?: ChildProcess
  private restartTimer?: NodeJS.Timeout
  private restartAttempts = 0
  private stopping = false

  constructor(log: Logger, storagePath: string, config: Go2RtcConfig = {}) {
    this.log = log
    this.config = config
    this.dataDir = path.join(storagePath, 'homebridge-camera-ffmpeg')
    this.apiPort = config.apiPort || DEFAULT_GO2RTC_API_PORT
    this.rtspPort = config.rtspPort || DEFAULT_GO2RTC_RTSP_PORT
    this.localApi = config.localApi ?? false
    this.configPath = config.configPath || path.join(this.dataDir, 'go2rtc.yaml')
  }

  public getApiPort(): number {
    return this.apiPort
  }

  public getRtspPort(): number {
    return this.rtspPort
  }

  public getConfigPath(): string {
    return this.configPath
  }

  public getRtspUrl(streamName: string): string {
    return `rtsp://127.0.0.1:${this.rtspPort}/${encodeURIComponent(streamName)}`
  }

  public getSnapshotUrl(streamName: string): string {
    return `http://127.0.0.1:${this.apiPort}/api/frame.jpeg?src=${encodeURIComponent(streamName)}`
  }

  public addStream(streamName: string, sourceUrl: string): void {
    this.streams.set(streamName, sourceUrl)
  }

  public ensureConfigFile(): void {
    mkdirSync(path.dirname(this.configPath), { recursive: true })
    if (existsSync(this.configPath)) {
      return
    }

    const apiListen = this.localApi ? `127.0.0.1:${this.apiPort}` : `:${this.apiPort}`
    const initialYaml = [
      '# Managed by homebridge-camera-ffmpeg',
      '# Xiaomi accounts added via the go2rtc WebUI (Add -> Xiaomi) are saved here automatically.',
      'api:',
      `  listen: "${apiListen}"`,
      'rtsp:',
      `  listen: "127.0.0.1:${this.rtspPort}"`,
      '',
    ].join('\n')

    writeFileSync(this.configPath, initialYaml, { encoding: 'utf8', mode: 0o600 })
    this.log.info(`Created initial go2rtc configuration at ${this.configPath}`, 'go2rtc')
  }

  public async ensureBinary(): Promise<string> {
    if (this.config.binaryPath) {
      if (!existsSync(this.config.binaryPath)) {
        throw new Error(`Configured go2rtc binaryPath does not exist: ${this.config.binaryPath}`)
      }
      return this.config.binaryPath
    }

    mkdirSync(this.dataDir, { recursive: true })
    const asset = resolveGo2RtcAsset()
    const binaryPath = path.join(this.dataDir, asset.binaryName)
    const versionFile = path.join(this.dataDir, 'go2rtc.version')

    if (existsSync(binaryPath) && existsSync(versionFile)) {
      const installedVersion = readFileSync(versionFile, 'utf8').trim()
      if (installedVersion === GO2RTC_VERSION) {
        return binaryPath
      }
    }

    const downloadUrl = `${GO2RTC_DOWNLOAD_BASE}/${asset.filename}`
    this.log.info(`Downloading go2rtc ${GO2RTC_VERSION} (${asset.filename})...`, 'go2rtc')

    const response = await fetch(downloadUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(120_000),
    })
    if (!response.ok) {
      throw new Error(`Failed to download go2rtc from ${downloadUrl}: HTTP ${response.status} ${response.statusText}`)
    }

    const buffer = Buffer.from(await response.arrayBuffer())
    if (!verifySha256(buffer, asset.sha256)) {
      throw new Error(`SHA-256 verification failed for ${asset.filename}. Aborting installation.`)
    }

    const tempDownload = path.join(this.dataDir, `${asset.filename}.download`)
    try {
      writeFileSync(tempDownload, buffer)

      if (asset.archive === 'none') {
        if (processPlatform !== 'win32') {
          chmodSync(tempDownload, 0o755)
        }
        renameSync(tempDownload, binaryPath)
      } else {
        const extractDir = path.join(this.dataDir, 'extract_tmp')
        rmSync(extractDir, { recursive: true, force: true })
        mkdirSync(extractDir, { recursive: true })
        try {
          if (asset.archive === 'tar.gz') {
            await execFileAsync('tar', ['-xzf', tempDownload, '-C', extractDir])
          } else {
            await execFileAsync('tar', ['-xf', tempDownload, '-C', extractDir])
          }

          const extractedFiles = readdirSync(extractDir)
          const extractedName = extractedFiles.find(f => f === asset.binaryName)
            ?? extractedFiles.find(f => f.startsWith('go2rtc'))
          const extractedBin = extractedName ? path.join(extractDir, extractedName) : ''
          if (!extractedBin || !existsSync(extractedBin)) {
            throw new Error(`Extracted archive did not contain expected binary: ${asset.binaryName} (found: ${extractedFiles.join(', ')})`)
          }
          if (processPlatform !== 'win32') {
            chmodSync(extractedBin, 0o755)
          }
          renameSync(extractedBin, binaryPath)
        } finally {
          rmSync(extractDir, { recursive: true, force: true })
          rmSync(tempDownload, { force: true })
        }
      }

      writeFileSync(versionFile, `${GO2RTC_VERSION}\n`, 'utf8')
      this.log.info(`Installed go2rtc ${GO2RTC_VERSION} at ${binaryPath}`, 'go2rtc')
      return binaryPath
    } catch (error) {
      rmSync(tempDownload, { force: true })
      throw error
    }
  }

  public async start(): Promise<void> {
    this.stopping = false
    const binaryPath = await this.ensureBinary()
    this.ensureConfigFile()
    await this.spawnProcess(binaryPath)
  }

  private async spawnProcess(binaryPath: string): Promise<void> {
    if (this.stopping) {
      return
    }

    this.log.info(`Starting go2rtc (WebUI port ${this.apiPort}, RTSP 127.0.0.1:${this.rtspPort})...`, 'go2rtc')
    const cp = spawn(binaryPath, ['-config', this.configPath], {
      cwd: this.dataDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    this.process = cp

    const attachLineLogger = (stream: NodeJS.ReadableStream | null, isError: boolean): void => {
      if (!stream) {
        return
      }
      const rl = readline.createInterface({ input: stream, terminal: false })
      rl.on('line', (line) => {
        const sanitized = redactCredentials(line)
        if (this.config.debug) {
          this.log.debug(sanitized, 'go2rtc', true)
        } else if (isError && /\b(?:ERR|FTL|ERROR|FATAL)\b/i.test(sanitized)) {
          this.log.warn(sanitized, 'go2rtc')
        }
      })
    }

    attachLineLogger(cp.stdout, false)
    attachLineLogger(cp.stderr, true)

    cp.on('error', (error: Error) => {
      this.log.error(`Failed to run go2rtc: ${error.message}`, 'go2rtc')
    })

    cp.on('exit', (code, signal) => {
      if (this.process === cp) {
        this.process = undefined
      }
      if (this.stopping) {
        this.log.debug(`go2rtc stopped (code=${code}, signal=${signal})`, 'go2rtc')
        return
      }

      this.restartAttempts++
      const delayMs = Math.min(30_000, 2000 * this.restartAttempts)
      this.log.warn(`go2rtc exited unexpectedly (code=${code}, signal=${signal}). Restarting in ${delayMs / 1000}s...`, 'go2rtc')
      this.restartTimer = setTimeout(() => {
        void this.spawnProcess(binaryPath).catch((err: Error) => {
          this.log.error(`Failed to restart go2rtc: ${err.message}`, 'go2rtc')
        })
      }, delayMs)
    })

    const ready = await this.waitUntilReady(15_000)
    if (ready) {
      this.restartAttempts = 0
      await this.registerAllStreams()
      await this.logStartupSummary(cp.pid)
    } else if (!this.stopping) {
      this.log.warn(`go2rtc did not respond on http://127.0.0.1:${this.apiPort}/api within 15s.`, 'go2rtc')
    }
  }

  public async fetchActiveStreams(): Promise<string[]> {
    try {
      const response = await fetch(`http://127.0.0.1:${this.apiPort}/api/streams`, {
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) {
        return [...this.streams.keys()]
      }
      const data = await response.json() as Record<string, unknown>
      if (data && typeof data === 'object') {
        return Object.keys(data)
      }
    } catch {
      // Fall back to streams registered by this manager
    }
    return [...this.streams.keys()]
  }

  public async logStartupSummary(pid?: number): Promise<void> {
    const host = this.localApi ? '127.0.0.1' : getLocalIpAddress()
    const webUiUrl = `http://${host}:${this.apiPort}`
    const apiUrl = `${webUiUrl}/api`
    const cfgSummary = inspectGo2RtcConfig(this.configPath)
    const activeStreams = await this.fetchActiveStreams()

    const authStatus = cfgSummary.apiAuthConfigured
      ? 'Enabled (configured in go2rtc.yaml)'
      : (this.localApi ? 'Localhost only (127.0.0.1)' : 'Not configured (open on LAN)')
    const xiaomiStatus = cfgSummary.xiaomiAccountIds.length > 0
      ? `${cfgSummary.xiaomiAccountIds.length} configured (Account IDs: ${cfgSummary.xiaomiAccountIds.join(', ')}; tokens redacted)`
      : `None yet — open ${webUiUrl} -> Add -> Xiaomi to pair`

    this.log.info('============================================================', 'go2rtc')
    this.log.info(`go2rtc ${GO2RTC_VERSION} started${pid ? ` (PID: ${pid})` : ''}`, 'go2rtc')
    this.log.info(`WebUI URL    : ${webUiUrl} (${this.localApi ? 'localhost only' : 'LAN'})`, 'go2rtc')
    this.log.info(`API Endpoint : ${apiUrl} (Streams: ${apiUrl}/streams)`, 'go2rtc')
    this.log.info(`API Auth     : ${authStatus}`, 'go2rtc')
    this.log.info(`RTSP Server  : rtsp://127.0.0.1:${this.rtspPort}/<stream> (loopback only)`, 'go2rtc')
    this.log.info(`Config File  : ${this.configPath}`, 'go2rtc')
    this.log.info(`Xiaomi Accts : ${xiaomiStatus}`, 'go2rtc')
    if (activeStreams.length > 0) {
      this.log.info(`Active Streams (${activeStreams.length}):`, 'go2rtc')
      for (const streamName of activeStreams) {
        this.log.info(
          `  - ${streamName} | RTSP: ${this.getRtspUrl(streamName)} | Snapshot: ${this.getSnapshotUrl(streamName)}`,
          'go2rtc',
        )
      }
    } else {
      this.log.info(`Active Streams: none yet — open ${webUiUrl} -> Add -> Xiaomi to add cameras`, 'go2rtc')
    }
    this.log.info('============================================================', 'go2rtc')
  }

  public async waitUntilReady(timeoutMs = 15_000): Promise<boolean> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline && !this.stopping) {
      try {
        const response = await fetch(`http://127.0.0.1:${this.apiPort}/api`, {
          signal: AbortSignal.timeout(1000),
        })
        if (response.ok) {
          return true
        }
      } catch {
        // Retry until deadline
      }
      await new Promise(resolve => setTimeout(resolve, 300))
    }
    return false
  }

  public async registerAllStreams(): Promise<void> {
    for (const [name, src] of this.streams) {
      await this.registerStream(name, src)
    }
  }

  public async registerStream(streamName: string, sourceUrl: string): Promise<void> {
    const url = `http://127.0.0.1:${this.apiPort}/api/streams?name=${encodeURIComponent(streamName)}&src=${encodeURIComponent(sourceUrl)}`
    try {
      const response = await fetch(url, {
        method: 'PUT',
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) {
        const body = await response.text()
        this.log.error(`Failed to register go2rtc stream "${streamName}": HTTP ${response.status} ${body}`, 'go2rtc')
      } else {
        this.log.info(`Registered go2rtc stream "${streamName}" -> ${redactCredentials(sourceUrl)}`, 'go2rtc')
      }
    } catch (error: any) {
      this.log.error(`Error registering go2rtc stream "${streamName}": ${error?.message || error}`, 'go2rtc')
    }
  }

  public stop(): void {
    this.stopping = true
    if (this.restartTimer) {
      clearTimeout(this.restartTimer)
      this.restartTimer = undefined
    }
    const cp = this.process
    if (cp && !cp.killed) {
      cp.kill('SIGTERM')
      setTimeout(() => {
        if (!cp.killed) {
          cp.kill('SIGKILL')
        }
      }, 2000).unref()
    }
    this.process = undefined
  }
}
