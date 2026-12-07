import crypto from "node:crypto";
import { AppError } from "../middleware/errorHandler.js";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const DATA_URI_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;

export interface CloudinaryConfig {
  configured: boolean;
  cloudName: string | null;
  apiKey: string | null;
  apiSecret: string | null;
  folder: string;
  maxFileSizeBytes: number;
}

export function getCloudinaryConfig(): CloudinaryConfig {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || null;
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || null;
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || null;

  return {
    configured: Boolean(cloudName && apiKey && apiSecret),
    cloudName,
    apiKey,
    apiSecret,
    folder: process.env.CLOUDINARY_PRODUCTS_FOLDER?.trim() || "akshav-cafe/products",
    maxFileSizeBytes: MAX_UPLOAD_BYTES,
  };
}

export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const sorted = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== "")
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto.createHash("sha1").update(`${sorted}${apiSecret}`).digest("hex");
}

export function validateImageDataUri(dataUri: string): {
  mimeType: string;
  byteLength: number;
  normalizedDataUri: string;
} {
  const trimmed = dataUri.trim();
  const match = DATA_URI_REGEX.exec(trimmed);
  if (!match) {
    throw new AppError(
      "Unsupported image format. Upload a valid JPEG, PNG, or WebP image file.",
      400
    );
  }

  const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, "");
  const decoded = Buffer.from(base64Body, "base64");

  if (decoded.byteLength === 0) {
    throw new AppError("Uploaded image file is empty.", 400);
  }

  if (decoded.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError("Image exceeds the 5 MB upload size limit.", 400);
  }

  return {
    mimeType,
    byteLength: decoded.byteLength,
    normalizedDataUri: `data:${mimeType};base64,${base64Body}`,
  };
}

export interface UploadedProductImage {
  imageUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
}

export async function uploadProductImageToCloudinary(
  dataUri: string,
  options?: { publicId?: string; overwrite?: boolean; folder?: string }
): Promise<UploadedProductImage> {
  const config = getCloudinaryConfig();
  if (!config.configured || !config.cloudName || !config.apiKey || !config.apiSecret) {
    throw new AppError(
      "Cloudinary image upload is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in server/.env or paste an image URL.",
      503
    );
  }

  const targetFolder = options?.folder?.trim() || config.folder;
  const { normalizedDataUri } = validateImageDataUri(dataUri);
  const timestamp = Math.floor(Date.now() / 1000);
  const signable: Record<string, string | number> = {
    folder: targetFolder,
    timestamp,
    ...(options?.publicId ? { public_id: options.publicId } : {}),
    ...(options?.overwrite !== undefined
      ? { overwrite: options.overwrite ? "true" : "false" }
      : {}),
  };
  const signature = signCloudinaryParams(signable, config.apiSecret);

  const form = new FormData();
  form.append("file", normalizedDataUri);
  form.append("api_key", config.apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", targetFolder);
  if (options?.publicId) form.append("public_id", options.publicId);
  if (options?.overwrite !== undefined)
    form.append("overwrite", options.overwrite ? "true" : "false");
  form.append("signature", signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`;
  const response = await fetch(endpoint, {
    method: "POST",
    body: form,
  });

  const payload = (await response.json().catch(() => null)) as {
    secure_url?: string;
    public_id?: string;
    width?: number;
    height?: number;
    format?: string;
    bytes?: number;
    error?: { message?: string };
  } | null;

  if (!response.ok || !payload?.secure_url || !payload?.public_id) {
    const cloudMsg = payload?.error?.message ?? "Cloudinary rejected the uploaded image.";
    throw new AppError(`Cloudinary upload failed: ${cloudMsg}`, 502);
  }

  return {
    imageUrl: payload.secure_url,
    publicId: payload.public_id,
    width: payload.width,
    height: payload.height,
    format: payload.format,
    bytes: payload.bytes,
  };
}
