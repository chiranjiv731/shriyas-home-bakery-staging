export const MAX_JSON_BYTES = 32 * 1024;
export function isPlainObject(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
export async function readJsonObject(request: Request, timeoutMs?: number): Promise<Record<string, unknown>> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null && Number.isFinite(Number(contentLength)) && Number(contentLength) > MAX_JSON_BYTES) {
    throw new Error("Request body too large");
  }

  const reader = request.body?.getReader();
  if (!reader) throw new Error("Invalid JSON");
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let timedOut = false;
  const deadline = timeoutMs === undefined ? null : Date.now() + timeoutMs;
  try {
    while (true) {
      let result: ReadableStreamReadResult<Uint8Array>;
      if (deadline === null) {
        result = await reader.read();
      } else {
        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
          timedOut = true;
          void reader.cancel().catch(() => {});
          throw new Error("Request body timed out");
        }

        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          result = await Promise.race([
            reader.read(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error("Request body timed out")), remainingMs);
            }),
          ]);
        } catch (error) {
          if (error instanceof Error && error.message === "Request body timed out") {
            timedOut = true;
            void reader.cancel().catch(() => {});
          }
          throw error;
        } finally {
          if (timer !== undefined) clearTimeout(timer);
        }
      }
      const { done, value } = result;
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_JSON_BYTES) {
        try { await reader.cancel(); } catch { /* The size limit still applies if cancellation fails. */ }
        throw new Error("Request body too large");
      }
      chunks.push(value);
    }
  } finally {
    if (!timedOut) reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let parsed: unknown;
  try { parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { throw new Error("Invalid JSON"); }
  if (!isPlainObject(parsed)) throw new Error("Expected a JSON object");
  return parsed;
}
export function requiredString(value: unknown, field: string, max = 200): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) throw new Error(`Invalid ${field}`);
  return value.trim();
}
export function optionalString(value: unknown, field: string, max = 1000): string | null { return value == null || value === "" ? null : requiredString(value, field, max); }
export function positiveInteger(value: unknown, field: string, max = 100): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`Invalid ${field}`);
  return value;
}
export function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
export function isPhone(value: unknown): value is string { return typeof value === "string" && /^[+0-9][0-9 ()-]{7,23}$/.test(value.trim()); }
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}
