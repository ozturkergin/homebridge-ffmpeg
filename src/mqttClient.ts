import type { Socket } from 'node:net'

import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import EventEmitter from 'node:events'
import net from 'node:net'
import tls from 'node:tls'

const MAX_PACKET_SIZE = 2 * 1024 * 1024 // 2 MB safety cap
const DEFAULT_KEEPALIVE_SECONDS = 60
const DEFAULT_RECONNECT_MS = 5000
const MAX_RECONNECT_MS = 60000

const CONNACK_ERRORS: Record<number, string> = {
  1: 'Connection refused: unacceptable protocol version',
  2: 'Connection refused: identifier rejected',
  3: 'Connection refused: server unavailable',
  4: 'Connection refused: bad username or password',
  5: 'Connection refused: not authorized',
}

export interface MqttClientOptions {
  host: string
  port?: number
  tls?: boolean
  username?: string
  password?: string
  clientId?: string
  keepalive?: number
  reconnectPeriod?: number
}

export function encodeRemainingLength(length: number): Buffer {
  if (!Number.isInteger(length) || length < 0 || length > 268_435_455) {
    throw new RangeError(`Invalid MQTT remaining length: ${length}`)
  }
  const bytes: number[] = []
  let value = length
  do {
    let digit = value % 128
    value = Math.floor(value / 128)
    if (value > 0) {
      digit |= 0x80
    }
    bytes.push(digit)
  } while (value > 0)
  return Buffer.from(bytes)
}

export function decodeRemainingLength(buffer: Buffer, offset = 1): { value: number, bytesRead: number } | null {
  let multiplier = 1
  let value = 0
  let bytesRead = 0

  while (bytesRead < 4) {
    if (offset + bytesRead >= buffer.length) {
      return null
    }
    const byte = buffer[offset + bytesRead]
    bytesRead++
    value += (byte & 0x7F) * multiplier
    if ((byte & 0x80) === 0) {
      return { value, bytesRead }
    }
    multiplier *= 128
  }

  throw new Error('Malformed MQTT remaining length')
}

export function encodeUtf8String(value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > 0xFFFF) {
    throw new RangeError(`MQTT UTF-8 string exceeds 65535 bytes: ${bytes.length}`)
  }
  const len = Buffer.alloc(2)
  len.writeUInt16BE(bytes.length, 0)
  return Buffer.concat([len, bytes])
}

export function buildConnectPacket(options: {
  clientId: string
  keepalive: number
  username?: string
  password?: string
}): Buffer {
  const hasPassword = options.password !== undefined && options.password !== ''
  const hasUsername = (options.username !== undefined && options.username !== '') || hasPassword

  let flags = 0x02 // Clean Session
  if (hasUsername) {
    flags |= 0x80
  }
  if (hasPassword) {
    flags |= 0x40
  }

  const variableHeader = Buffer.alloc(10)
  variableHeader.writeUInt16BE(4, 0)
  variableHeader.write('MQTT', 2, 'ascii')
  variableHeader[6] = 4 // MQTT 3.1.1
  variableHeader[7] = flags
  variableHeader.writeUInt16BE(options.keepalive, 8)

  const payloadParts: Buffer[] = [encodeUtf8String(options.clientId)]
  if (hasUsername) {
    payloadParts.push(encodeUtf8String(options.username ?? ''))
  }
  if (hasPassword) {
    payloadParts.push(encodeUtf8String(options.password!))
  }

  const body = Buffer.concat([variableHeader, ...payloadParts])
  return Buffer.concat([Buffer.from([0x10]), encodeRemainingLength(body.length), body])
}

export function buildSubscribePacket(packetId: number, topic: string, qos: 0 | 1 = 0): Buffer {
  const idBuf = Buffer.alloc(2)
  idBuf.writeUInt16BE(packetId, 0)
  const body = Buffer.concat([idBuf, encodeUtf8String(topic), Buffer.from([qos])])
  return Buffer.concat([Buffer.from([0x82]), encodeRemainingLength(body.length), body])
}

export class MqttClient extends EventEmitter {
  private readonly host: string
  private readonly port: number
  private readonly useTls: boolean
  private readonly username?: string
  private readonly password?: string
  private readonly clientId: string
  private readonly keepalive: number
  private readonly reconnectPeriod: number

  private socket?: Socket
  private buffer: Buffer = Buffer.alloc(0)
  private nextPacketId = 1
  private connected = false
  private closed = false
  private pingPending = false
  private keepaliveTimer?: NodeJS.Timeout
  private reconnectTimer?: NodeJS.Timeout
  private reconnectAttempts = 0

  constructor(options: MqttClientOptions) {
    super()
    this.host = options.host.replace(/^mqtts?:\/\//i, '').trim()
    this.port = options.port || (options.tls ? 8883 : 1883)
    this.useTls = options.tls ?? false
    this.username = options.username
    this.password = options.password
    this.clientId = options.clientId || `hb-ffmpeg-${randomBytes(4).toString('hex')}`
    this.keepalive = options.keepalive ?? DEFAULT_KEEPALIVE_SECONDS
    this.reconnectPeriod = options.reconnectPeriod ?? DEFAULT_RECONNECT_MS
    this.connect()
  }

  public subscribe(topic: string, qos: 0 | 1 = 0): void {
    if (!this.socket || !this.connected) {
      return
    }
    const packetId = this.nextPacketId
    this.nextPacketId = this.nextPacketId >= 0xFFFF ? 1 : this.nextPacketId + 1
    this.socket.write(buildSubscribePacket(packetId, topic, qos))
  }

  public end(): void {
    this.closed = true
    this.connected = false
    this.clearTimers()
    if (this.socket) {
      try {
        if (!this.socket.destroyed) {
          this.socket.write(Buffer.from([0xE0, 0x00]))
          this.socket.end()
        }
      } catch {
        this.socket.destroy()
      }
      this.socket = undefined
    }
  }

  private connect(): void {
    if (this.closed) {
      return
    }
    this.clearTimers()
    this.buffer = Buffer.alloc(0)
    this.connected = false
    this.pingPending = false

    const onSocketConnect = (): void => {
      const connectPacket = buildConnectPacket({
        clientId: this.clientId,
        keepalive: this.keepalive,
        username: this.username,
        password: this.password,
      })
      this.socket?.write(connectPacket)
    }

    const socket: Socket = this.useTls
      ? tls.connect({ host: this.host, port: this.port, servername: this.host }, onSocketConnect)
      : net.connect({ host: this.host, port: this.port }, onSocketConnect)

    this.socket = socket

    socket.on('data', (chunk: Buffer) => {
      if (this.socket !== socket) {
        return
      }
      this.handleData(chunk)
    })

    socket.on('error', (error: Error) => {
      if (this.socket !== socket) {
        return
      }
      this.emit('error', error)
    })

    socket.on('close', () => {
      if (this.socket !== socket) {
        return
      }
      this.socket = undefined
      this.connected = false
      this.clearTimers()
      this.emit('close')
      this.scheduleReconnect()
    })
  }

  private handleData(chunk: Buffer): void {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk])

    if (this.buffer.length > MAX_PACKET_SIZE) {
      this.emit('error', new Error('MQTT incoming buffer exceeded maximum size'))
      this.socket?.destroy()
      return
    }

    while (this.buffer.length >= 2) {
      let decoded: { value: number, bytesRead: number } | null
      try {
        decoded = decodeRemainingLength(this.buffer, 1)
      } catch (error) {
        this.emit('error', error instanceof Error ? error : new Error(String(error)))
        this.socket?.destroy()
        return
      }

      if (!decoded) {
        return
      }

      const headerLength = 1 + decoded.bytesRead
      const totalLength = headerLength + decoded.value
      if (totalLength > MAX_PACKET_SIZE) {
        this.emit('error', new Error(`MQTT packet too large: ${totalLength} bytes`))
        this.socket?.destroy()
        return
      }

      if (this.buffer.length < totalLength) {
        return
      }

      const firstByte = this.buffer[0]
      const body = this.buffer.subarray(headerLength, totalLength)
      this.buffer = this.buffer.subarray(totalLength)

      this.handlePacket(firstByte, body)
    }
  }

  private handlePacket(firstByte: number, body: Buffer): void {
    const packetType = (firstByte >> 4) & 0x0F

    switch (packetType) {
      case 2: { // CONNACK
        if (body.length < 2) {
          this.emit('error', new Error('Malformed MQTT CONNACK packet'))
          this.socket?.destroy()
          return
        }
        const returnCode = body[1]
        if (returnCode === 0) {
          this.connected = true
          this.reconnectAttempts = 0
          this.startKeepalive()
          this.emit('connect')
        } else {
          const message = CONNACK_ERRORS[returnCode] ?? `Connection refused (code ${returnCode})`
          this.emit('error', new Error(message))
          this.socket?.destroy()
        }
        break
      }
      case 3: { // PUBLISH
        const qos = (firstByte >> 1) & 0x03
        if (body.length < 2) {
          return
        }
        const topicLength = body.readUInt16BE(0)
        let offset = 2 + topicLength
        if (offset > body.length) {
          return
        }
        const topic = body.subarray(2, offset).toString('utf8')
        if (qos > 0) {
          if (offset + 2 > body.length) {
            return
          }
          const packetId = body.readUInt16BE(offset)
          offset += 2
          if (qos === 1) {
            const puback = Buffer.alloc(4)
            puback[0] = 0x40
            puback[1] = 0x02
            puback.writeUInt16BE(packetId, 2)
            this.socket?.write(puback)
          } else if (qos === 2) {
            const pubrec = Buffer.alloc(4)
            pubrec[0] = 0x50
            pubrec[1] = 0x02
            pubrec.writeUInt16BE(packetId, 2)
            this.socket?.write(pubrec)
          }
        }
        const payload = Buffer.from(body.subarray(offset))
        this.emit('message', topic, payload)
        break
      }
      case 6: { // PUBREL (QoS 2)
        if (body.length >= 2) {
          const pubcomp = Buffer.alloc(4)
          pubcomp[0] = 0x70
          pubcomp[1] = 0x02
          pubcomp.writeUInt16BE(body.readUInt16BE(0), 2)
          this.socket?.write(pubcomp)
        }
        break
      }
      case 13: { // PINGRESP
        this.pingPending = false
        break
      }
      default:
        // SUBACK (9), UNSUBACK (11), etc. require no action
        break
    }
  }

  private startKeepalive(): void {
    if (this.keepalive <= 0) {
      return
    }
    this.keepaliveTimer = setInterval(() => {
      if (!this.socket || !this.connected) {
        return
      }
      if (this.pingPending) {
        this.emit('error', new Error('MQTT keepalive timeout'))
        this.socket.destroy()
        return
      }
      this.pingPending = true
      this.socket.write(Buffer.from([0xC0, 0x00]))
    }, this.keepalive * 1000)
    this.keepaliveTimer.unref()
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectPeriod <= 0) {
      return
    }
    const delay = Math.min(this.reconnectPeriod * 2 ** Math.min(this.reconnectAttempts, 4), MAX_RECONNECT_MS)
    this.reconnectAttempts++
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined
      this.connect()
    }, delay)
    this.reconnectTimer.unref()
  }

  private clearTimers(): void {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer)
      this.keepaliveTimer = undefined
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = undefined
    }
  }
}

export function connectMqtt(options: MqttClientOptions): MqttClient {
  return new MqttClient(options)
}
