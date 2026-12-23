import crypto from "node:crypto";

export interface VapidRuntimeConfig {
  configured: boolean;
  publicKey: string | null;
  privateKey: string | null;
  subject: string;
}

export interface StoredPushSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface WebPushSendResult {
  ok: boolean;
  statusCode: number;
  gone: boolean;
  errorMessage?: string;
}

function pad32(buf: Buffer): Buffer {
  if (buf.length === 32) return buf;
  if (buf.length > 32) return buf.subarray(buf.length - 32);
  return Buffer.concat([Buffer.alloc(32 - buf.length, 0), buf]);
}

export function generateVapidKeyPair(): { publicKey: string; privateKey: string } {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const publicKey = ecdh.getPublicKey(undefined, "uncompressed").toString("base64url");
  const privateKey = pad32(ecdh.getPrivateKey()).toString("base64url");
  return { publicKey, privateKey };
}

export function getVapidRuntimeConfig(): VapidRuntimeConfig {
  const publicKey = (process.env.VAPID_PUBLIC_KEY ?? "").trim() || null;
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? "").trim() || null;
  const subject = (process.env.VAPID_SUBJECT ?? "").trim() || "mailto:hello@akshavhealthycafe.com";

  return {
    configured: Boolean(publicKey && privateKey),
    publicKey,
    privateKey,
    subject,
  };
}

export function createVapidJwt(params: {
  audience: string;
  publicKey: string;
  privateKey: string;
  subject: string;
  expiresInSeconds?: number;
}): string {
  const pubBuf = Buffer.from(params.publicKey, "base64url");
  const privBuf = pad32(Buffer.from(params.privateKey, "base64url"));
  if (pubBuf.length !== 65 || pubBuf[0] !== 0x04) {
    throw new Error("Invalid VAPID public key format.");
  }

  const header = Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })).toString("base64url");
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + (params.expiresInSeconds ?? 12 * 60 * 60);
  const claims = Buffer.from(
    JSON.stringify({
      aud: params.audience,
      exp,
      sub: params.subject,
    })
  ).toString("base64url");

  const signingInput = `${header}.${claims}`;

  const privateKeyObj = crypto.createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: pubBuf.subarray(1, 33).toString("base64url"),
      y: pubBuf.subarray(33, 65).toString("base64url"),
      d: privBuf.toString("base64url"),
    },
    format: "jwk",
  });

  const signature = crypto.sign("sha256", Buffer.from(signingInput), {
    key: privateKeyObj,
    dsaEncoding: "ieee-p1363",
  });

  return `${signingInput}.${signature.toString("base64url")}`;
}

export function encryptWebPushPayload(
  payloadJson: string,
  p256dhBase64Url: string,
  authBase64Url: string
): Buffer {
  const uaPublic = Buffer.from(p256dhBase64Url, "base64url");
  const authSecret = Buffer.from(authBase64Url, "base64url");

  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Invalid push subscription p256dh key.");
  }
  if (authSecret.length !== 16) {
    throw new Error("Invalid push subscription auth secret.");
  }

  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(undefined, "uncompressed");
  const sharedSecret = ecdh.computeSecret(uaPublic);

  const ikmInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, asPublic]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", sharedSecret, authSecret, ikmInfo, 32));

  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(
    crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16)
  );
  const nonce = Buffer.from(
    crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12)
  );

  // Final record delimiter byte 0x02 per RFC 8188
  const plaintext = Buffer.concat([Buffer.from(payloadJson, "utf8"), Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);

  return Buffer.concat([header, ciphertext, authTag]);
}

export async function sendWebPushMessage(
  subscription: StoredPushSubscription,
  payload: WebPushPayload
): Promise<WebPushSendResult> {
  const cfg = getVapidRuntimeConfig();
  if (!cfg.configured || !cfg.publicKey || !cfg.privateKey) {
    return {
      ok: false,
      statusCode: 0,
      gone: false,
      errorMessage: "VAPID keys are not configured on the server.",
    };
  }

  let audience: string;
  try {
    audience = new URL(subscription.endpoint).origin;
  } catch {
    return {
      ok: false,
      statusCode: 0,
      gone: true,
      errorMessage: "Invalid push endpoint URL.",
    };
  }

  try {
    const jwt = createVapidJwt({
      audience,
      publicKey: cfg.publicKey,
      privateKey: cfg.privateKey,
      subject: cfg.subject,
    });

    const body = encryptWebPushPayload(
      JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url ?? "/",
        tag: payload.tag ?? "akshav-update",
        icon: payload.icon ?? "/icons/pwa-192x192.png",
        badge: payload.badge ?? "/favicon.svg",
      }),
      subscription.p256dh,
      subscription.auth
    );

    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        TTL: "86400",
        Urgency: "normal",
        Authorization: `vapid t=${jwt}, k=${cfg.publicKey}`,
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(6000),
    });

    if (response.status >= 200 && response.status < 300) {
      return { ok: true, statusCode: response.status, gone: false };
    }

    const gone = response.status === 404 || response.status === 410;
    const errText = await response.text().catch(() => "");
    return {
      ok: false,
      statusCode: response.status,
      gone,
      errorMessage: errText.slice(0, 180) || `Push service HTTP ${response.status}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      statusCode: 0,
      gone: false,
      errorMessage: err instanceof Error ? err.message : "Web Push delivery failed.",
    };
  }
}
