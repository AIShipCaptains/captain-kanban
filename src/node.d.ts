// The few Node built-ins the worker uses; it runs in Node, but the plugin has no @types/node.
declare module 'node:fs/promises' {
  export const constants: { R_OK: number; W_OK: number; X_OK: number }
  export function access(path: string, mode: number): Promise<void>
  export function readFile(path: string | URL, encoding: 'utf8'): Promise<string>
  export function readFile(path: string): Promise<Buffer>
  export function writeFile(path: string, data: string | Uint8Array): Promise<void>
  export function appendFile(path: string, data: string): Promise<void>
  export function mkdir(path: string, options: { recursive: true }): Promise<string | undefined>
  export function mkdir(path: string): Promise<undefined>
  export function mkdtemp(prefix: string): Promise<string>
  export function readdir(path: string): Promise<string[]>
  export type Dirent = { name: string; isDirectory(): boolean; isFile(): boolean; isSymbolicLink(): boolean }
  export function readdir(path: string, options: { withFileTypes: true }): Promise<Dirent[]>
  export function symlink(target: string, path: string): Promise<void>
  export function rename(from: string, to: string): Promise<void>
  export function rm(path: string, options?: { force?: boolean; recursive?: boolean }): Promise<void>
  export function stat(path: string): Promise<{ isDirectory(): boolean; isFile(): boolean; size: number; mtimeMs: number }>
}

declare module 'node:zlib' {
  export function inflateSync(data: Uint8Array, options: { maxOutputLength: number }): Buffer
  export function deflateSync(data: Uint8Array, options: { level: number }): Buffer
}

interface Buffer extends Uint8Array {
  readUInt32BE(at: number): number
  writeUInt32BE(value: number, at: number): number
  subarray(from?: number, to?: number): Buffer
  toString(encoding?: 'hex' | 'latin1' | 'base64', from?: number, to?: number): string
}
declare const Buffer: {
  alloc(size: number): Buffer
  concat(parts: readonly Uint8Array[]): Buffer
  from(text: string, encoding?: 'hex' | 'latin1' | 'base64'): Buffer
}

declare module 'node:child_process' {
  export function execFile(
    file: string,
    args: readonly string[],
    options: { timeout: number; maxBuffer: number; env: Record<string, string | undefined> },
    done: (error: { code?: string | number } | null, stdout: string, stderr: string) => void
  ): { stdin: { on(event: 'error', listener: (error: Error) => void): void; end(text: string): void } | null }
}

declare const process: { platform: string; env: Record<string, string | undefined> }

declare module 'node:os' {
  export function platform(): string
  export function hostname(): string
  export function homedir(): string
  export function tmpdir(): string
  export function networkInterfaces(): Record<string, { address: string; netmask: string; family: string | number }[] | undefined>
}

declare module 'node:path' {
  export function normalize(path: string): string
}

declare module 'node:http' {
  export type IncomingMessage = {
    method?: string
    url?: string
    headers: Record<string, string | undefined>
    setEncoding(encoding: 'utf8'): void
    on(event: 'data', listener: (chunk: string) => void): void
    on(event: 'end', listener: () => void): void
    on(event: 'error', listener: (error: Error) => void): void
    destroy(): void
  }
  export type ServerResponse = {
    writeHead(status: number, headers: Record<string, string>): void
    end(text: string): void
    destroy(): void
  }
  export type Server = {
    requestTimeout: number
    listen(port: number, host: string, done: () => void): void
    once(event: 'error', listener: (error: Error) => void): void
    on(event: 'error', listener: (error: Error) => void): void
    address(): { port: number } | string | null
    close(done: () => void): void
    closeAllConnections(): void
  }
  export function request(
    url: string,
    options: { method: string; headers: Record<string, string> },
    done: (reply: { statusCode: number; headers: Record<string, string | undefined>; setEncoding(encoding: 'utf8'): void; on(event: 'data' | 'end', listener: (chunk: string) => void): void }) => void
  ): { on(event: 'error', listener: (error: Error) => void): void; end(body: string): void }
  export function createServer(answer: (request: IncomingMessage, response: ServerResponse) => void): Server
}
