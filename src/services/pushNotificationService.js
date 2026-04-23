import admin from './firebase.js'; // Firebase Admin SDK
import Requestee from '../models/Requestee.js';
import Provider from '../models/Provider.js';
import Notification from '../models/Notification.js'; // <-- NEW

const getModel = (role) => {
  if (role === 'requestee') return Requestee;
  if (role === 'provider') return Provider;
  return null;
};

/**
 * Send push notification and store it in DB
 */
export async function sendPushToAccount({
  role,
  accountId,
  title,
  messageBody,
  type,
  extraData = {},
  ttlSeconds = 3600,
  collapseKey,
}) {
  const Model = getModel(role);
  if (!Model) return;

  // Fetch device tokens
  const doc = await Model.findById(accountId).select('device_tokens name').lean();
  if (!doc?.device_tokens?.length) return;

  const tokens = doc.device_tokens;

  //  Prepare push message
  const message = {
    tokens,
    notification: { title, body: messageBody },
    data: {
      role,
      type: String(type || ''),
      ...Object.fromEntries(Object.entries(extraData).map(([k, v]) => [k, String(v)])),
    },
    android: {
      collapseKey: collapseKey || type || 'general',
      priority: 'high',
      ttl: ttlSeconds * 1000,
      notification: { sound: 'default' },
    },
    apns: {
      headers: {
        'apns-priority': '10',
        ...(ttlSeconds ? { 'apns-expiration': String(Math.floor(Date.now() / 1000) + ttlSeconds) } : {}),
      },
      payload: { aps: { sound: 'default' } },
    },
  };

  // Send push notifications
  let resp;
  try {
    resp = await admin.messaging().sendEachForMulticast(message);
  } catch (err) {
    console.error('Error sending push notification:', err);
  }

  //  Remove invalid tokens
  const invalidTokens = [];
  resp?.responses.forEach((r, i) => {
    if (!r.success) {
      const code = r.error?.errorInfo?.code || r.error?.code;
      if (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token'
      ) {
        invalidTokens.push(tokens[i]);
      }
    }
  });
  if (invalidTokens.length) {
    await Model.updateOne({ _id: accountId }, { $pull: { device_tokens: { $in: invalidTokens } } });
  }

  // Save notification in DB (for in-app display)
  try {
    await Notification.create({
      userId: accountId,
      role,
      title,
      body: messageBody,
      type: type || 'general',
      data: extraData,
      read: false,
    });
  } catch (err) {
    console.error('Error saving notification to DB:', err);
  }
}

// Convenience wrappers
export const sendToRequestee = (options) => sendPushToAccount({ role: 'requestee', ...options });
export const sendToProvider = (options) => sendPushToAccount({ role: 'provider', ...options });
