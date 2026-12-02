import { readFileSync } from 'fs';
import { describe, it, expect, vi } from 'vitest';
import { getVersion, redactCredentials } from './settings.js';

vi.mock('fs');

describe('getVersion', () => {
    it('should return the version from package.json', () => {
        const mockVersion = '1.0.0';
        const mockPackageJson = JSON.stringify({ version: mockVersion });

        vi.mocked(readFileSync).mockReturnValue(mockPackageJson);

        const version = getVersion();
        expect(version).toBe(mockVersion);
    });

    it('should throw an error if package.json is invalid', () => {
        vi.mocked(readFileSync).mockReturnValue('invalid json');

        expect(() => getVersion()).toThrow(SyntaxError);
    });
});

describe('redactCredentials', () => {
    it('should redact credentials in RTSP and HTTP URLs', () => {
        expect(redactCredentials('-i rtsp://admin:secret123@192.168.1.10:554/stream'))
            .toBe('-i rtsp://***:***@192.168.1.10:554/stream');
        expect(redactCredentials('-i https://user:p%40ss@cam.local/snapshot.jpg'))
            .toBe('-i https://***:***@cam.local/snapshot.jpg');
    });

    it('should leave URLs without credentials unchanged', () => {
        expect(redactCredentials('-i rtsp://192.168.1.10:554/stream'))
            .toBe('-i rtsp://192.168.1.10:554/stream');
    });
});