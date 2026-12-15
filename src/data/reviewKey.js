// A generated 128-bit key, formatted in groups for copying. Never derive it
// from a short PIN, a hotel name or another human-chosen password.
export function reviewKey(code) {
  const hex = code.replace(/[-\s]/g, "");
  if (!/^[\da-f]{32}$/i.test(hex)) throw new Error("Invalid access code.");
  const bytes = Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

// Each sealed file starts with a fresh 12-byte IV and ends with the GCM tag.
export async function sealReview(text, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  const bytes = new Uint8Array(iv.length + data.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(data), iv.length);
  return bytes;
}

export async function decryptReview(bytes, key) {
  const iv = bytes.subarray(0, 12);
  const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, bytes.subarray(12));
  return new TextDecoder().decode(data);
}
