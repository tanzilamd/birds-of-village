export interface ImageInfo {
  ext: "webp" | "jpg" | "png";
  mime: "image/webp" | "image/jpeg" | "image/png";
  width: number;
  height: number;
}

/**
 * Reads the real format and size from the file's own bytes. File names and the browser's declared
 * type are ignored, so a renamed script or SVG is rejected.
 */
export function readImageInfo(bytes: Uint8Array): ImageInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
  const result = (ext: ImageInfo["ext"], mime: ImageInfo["mime"], width: number, height: number): ImageInfo | null =>
    width > 0 && height > 0 ? { ext, mime, width, height } : null;

  if (bytes.length > 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && ascii(12, 4) === "IHDR") {
    return result("png", "image/png", view.getUint32(16), view.getUint32(20));
  }

  if (bytes.length > 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4);
    if (chunk === "VP8 ") return result("webp", "image/webp", view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      return result("webp", "image/webp", (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    if (chunk === "VP8X") {
      const width = 1 + bytes[24]! + (bytes[25]! << 8) + (bytes[26]! << 16);
      const height = 1 + bytes[27]! + (bytes[28]! << 8) + (bytes[29]! << 16);
      return result("webp", "image/webp", width, height);
    }
    return null;
  }

  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1]!;
      if (marker === 0xff) {
        offset += 1;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return result("jpg", "image/jpeg", view.getUint16(offset + 7), view.getUint16(offset + 5));
      }
      if (marker === 0xd9 || marker === 0xda) return null;
      offset += 2 + view.getUint16(offset + 2);
    }
  }
  return null;
}
