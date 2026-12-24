import type { AddressInfo } from 'node:net'

import { Buffer } from 'node:buffer'
import net from 'node:net'

import { afterEach, describe, expect, it } from 'vitest'

import {
  buildConnectPacket,
  buildSubscribePacket,
  connectMqtt,
  decodeRemainingLength,
  encodeRemainingLength,
  encodeUtf8String,
} from './mqttClient.js'

const servers: net.Server[] = []

function buildPublishPacket(topic: string, payload: string, qos: 0 | 1 = 0, packetId = 1): Buffer {
  const topicBuf = encodeUtf8String(topic)
  const payloadBuf = Buffer.from(payload, 'utf8')
  const idBuf = qos > 0 ? Buffer.from([(packetId >> 8) & 0xFF, packetId & 0xFF]) : Buffer.alloc(0)
  const body = Buffer.concat([topicBuf, idBuf, payloadBuf])
  const headerByte = 0x30 | (qos << 1)
  return Buffer.concat([Buffer.from([headerByte]), encodeRemainingLength(body.length), body])
}

async function startMockBroker(
  onConnection: (socket: net.Socket) => void,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer(onConnection)
    servers.push(server)
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      resolve((server.address() as AddressInfo).port)
    })
  })
}

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop()!
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})

describe('mqttClient packet codecs', () => {
  it('encodes and decodes MQTT variable remaining lengths', () => {
    for (const n of [0, 1, 127, 128, 16383, 16384, 2_097_151]) {
      const encoded = encodeRemainingLength(n)
      const packet = Buffer.concat([Buffer.from([0x30]), encoded])
      const decoded = decodeRemainingLength(packet, 1)
      expect(decoded).toEqual({ value: n, bytesRead: encoded.length })
    }
    // Incomplete multi-byte length returns null
    expect(decodeRemainingLength(Buffer.from([0x30, 0x80]), 1)).toBeNull()
    // Malformed >4-byte length throws
    expect(() => decodeRemainingLength(Buffer.from([0x30, 0x80, 0x80, 0x80, 0x80]), 1)).toThrow(/Malformed/)
  })

  it('builds CONNECT packets with optional auth flags', () => {
    const anon = buildConnectPacket({ clientId: 'test-client', keepalive: 60 })
    expect(anon[0]).toBe(0x10)
    expect(anon.subarray(2, 8)).toEqual(Buffer.from([0x00, 0x04, 0x4D, 0x51, 0x54, 0x54]))
    expect(anon[8]).toBe(4) // MQTT 3.1.1
    expect(anon[9]).toBe(0x02) // Clean session only

    const authed = buildConnectPacket({ clientId: 'test-client', keepalive: 30, username: 'alice', password: 'secret' })
    expect(authed[9]).toBe(0xC2) // Clean session + username + password
    expect(authed.includes(Buffer.from('alice'))).toBe(true)
    expect(authed.includes(Buffer.from('secret'))).toBe(true)
  })

  it('builds SUBSCRIBE packets with fixed header 0x82', () => {
    const pkt = buildSubscribePacket(7, 'home/camera/motion', 0)
    expect(pkt[0]).toBe(0x82)
    expect(pkt.readUInt16BE(2)).toBe(7)
    expect(pkt.includes(Buffer.from('home/camera/motion'))).toBe(true)
  })
})

describe('mqttClient TCP integration', () => {
  it('connects, authenticates, subscribes, and receives fragmented and QoS 1 messages', async () => {
    const receivedByBroker: Buffer[] = []
    let brokerSocket: net.Socket | undefined

    const port = await startMockBroker((socket) => {
      brokerSocket = socket
      socket.on('data', (chunk) => {
        receivedByBroker.push(chunk)
        const packetType = (chunk[0] >> 4) & 0x0F
        if (packetType === 1) {
          // Reply CONNACK accepted
          socket.write(Buffer.from([0x20, 0x02, 0x00, 0x00]))
        } else if (packetType === 8) {
          // Reply SUBACK
          const pid = chunk.readUInt16BE(2)
          socket.write(Buffer.from([0x90, 0x03, (pid >> 8) & 0xFF, pid & 0xFF, 0x00]))

          // Send fragmented QoS 0 PUBLISH + coalesced QoS 1 PUBLISH
          const pub0 = buildPublishPacket('home/cam', 'ON', 0)
          const pub1 = buildPublishPacket('home/doorbell', 'RING', 1, 42)
          socket.write(pub0.subarray(0, 5))
          setTimeout(() => {
            socket.write(Buffer.concat([pub0.subarray(5), pub1]))
          }, 15)
        }
      })
    })

    const messages: Array<{ topic: string, payload: string }> = []
    const client = connectMqtt({
      host: '127.0.0.1',
      port,
      username: 'ergin',
      password: 'pw',
      keepalive: 0,
      reconnectPeriod: 0,
    })

    await new Promise<void>((resolve, reject) => {
      client.on('error', reject)
      client.on('connect', () => {
        client.subscribe('home/#')
      })
      client.on('message', (topic: string, payload: Buffer) => {
        messages.push({ topic, payload: payload.toString('utf8') })
        if (messages.length === 2) {
          resolve()
        }
      })
    })

    expect(messages).toEqual([
      { topic: 'home/cam', payload: 'ON' },
      { topic: 'home/doorbell', payload: 'RING' },
    ])

    // Wait briefly so PUBACK and DISCONNECT arrive at broker
    await new Promise(resolve => setTimeout(resolve, 20))
    client.end()
    await new Promise(resolve => setTimeout(resolve, 20))
    brokerSocket?.destroy()

    const allBrokerData = Buffer.concat(receivedByBroker)
    // Verify PUBACK (0x40 0x02 0x00 0x2A) for packetId 42
    expect(allBrokerData.includes(Buffer.from([0x40, 0x02, 0x00, 0x2A]))).toBe(true)
    // Verify DISCONNECT (0xE0 0x00)
    expect(allBrokerData.includes(Buffer.from([0xE0, 0x00]))).toBe(true)
  })

  it('emits an error when broker rejects credentials in CONNACK', async () => {
    const port = await startMockBroker((socket) => {
      socket.once('data', () => {
        // CONNACK code 4: bad username or password
        socket.write(Buffer.from([0x20, 0x02, 0x00, 0x04]))
      })
    })

    const client = connectMqtt({
      host: '127.0.0.1',
      port,
      username: 'bad',
      password: 'wrong',
      keepalive: 0,
      reconnectPeriod: 0,
    })

    const err = await new Promise<Error>((resolve) => {
      client.once('error', resolve)
    })
    client.end()
    expect(err.message).toMatch(/bad username or password/i)
  })
})
