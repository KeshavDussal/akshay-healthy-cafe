import { fetchPushConfig, subscribeWebPush, unsubscribeWebPush } from "./notificationApi";

export function isWebPushBrowserSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function getActiveBrowserPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushBrowserSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function enableBrowserWebPush(): Promise<{
  subscribed: boolean;
  message: string;
}> {
  if (!isWebPushBrowserSupported()) {
    throw new Error("This browser does not support Web Push notifications.");
  }

  const config = await fetchPushConfig();
  if (!config.configured || !config.publicKey) {
    throw new Error(
      "Web Push keys are not configured on the server yet. Ask admin to set VAPID keys."
    );
  }

  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked in your browser site settings."
        : "Notification permission was dismissed."
    );
  }

  const registration =
    (await navigator.serviceWorker.getRegistration("/")) ??
    (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.publicKey) as unknown as BufferSource,
    });
  }

  const p256dh = arrayBufferToBase64Url(subscription.getKey("p256dh"));
  const auth = arrayBufferToBase64Url(subscription.getKey("auth"));
  if (!p256dh || !auth) {
    throw new Error("Browser generated an incomplete push subscription key.");
  }

  const res = await subscribeWebPush({
    endpoint: subscription.endpoint,
    keys: { p256dh, auth },
  });

  return { subscribed: true, message: res.message };
}

export async function disableBrowserWebPush(): Promise<{ message: string }> {
  const existing = await getActiveBrowserPushSubscription();
  const endpoint = existing?.endpoint;
  if (existing) {
    await existing.unsubscribe().catch(() => undefined);
  }
  return unsubscribeWebPush(endpoint);
}
