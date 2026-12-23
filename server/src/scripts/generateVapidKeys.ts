import { generateVapidKeyPair } from "../lib/webPush.js";

const { publicKey, privateKey } = generateVapidKeyPair();

console.log("Add these to server/.env on your server:");
console.log(`VAPID_PUBLIC_KEY="${publicKey}"`);
console.log(`VAPID_PRIVATE_KEY="${privateKey}"`);
console.log('VAPID_SUBJECT="mailto:hello@akshavhealthycafe.com"');
