import { getMessaging } from 'firebase-admin/messaging';
import { DeviceToken, type DeviceSubjectType } from '../models/DeviceToken';
import { StaffUser } from '../models/StaffUser';
import { getFirebaseAdminApp } from '../utils/firebaseAuth';

export async function registerDeviceToken(
  subjectId: string,
  subjectType: DeviceSubjectType,
  token: string,
  platform: 'android' | 'ios' | 'web' = 'android'
): Promise<void> {
  await DeviceToken.findOneAndUpdate(
    { token },
    { $set: { subjectId, subjectType, platform } },
    { upsert: true, new: true }
  );
}

export async function unregisterDeviceToken(
  subjectId: string,
  subjectType: DeviceSubjectType,
  token?: string
): Promise<void> {
  if (token) {
    await DeviceToken.deleteMany({ subjectId, subjectType, token });
  } else {
    await DeviceToken.deleteMany({ subjectId, subjectType });
  }
}

async function sendToTokens(
  tokens: string[],
  payload: {
    title: string;
    body: string;
    channelId: string;
    data?: Record<string, string>;
  }
): Promise<void> {
  if (tokens.length === 0) return;
  const fbApp = getFirebaseAdminApp();
  if (!fbApp) return;

  try {
    const messaging = getMessaging(fbApp);
    const res = await messaging.sendEachForMulticast({
      tokens,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: payload.data ?? {},
      android: {
        priority: 'high',
        notification: {
          channelId: payload.channelId,
          sound: 'default',
        },
      },
    });

    const invalidTokens: string[] = [];
    res.responses.forEach((r, idx) => {
      const code = r.error?.code;
      if (
        !r.success &&
        (code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token')
      ) {
        const t = tokens[idx];
        if (t) invalidTokens.push(t);
      }
    });
    if (invalidTokens.length > 0) {
      await DeviceToken.deleteMany({ token: { $in: invalidTokens } });
    }
  } catch {
    // Non-fatal: push delivery must never break order transitions
  }
}

export async function sendPushToCustomer(
  customerId: string,
  payload: { title: string; body: string; orderId?: string; status?: string }
): Promise<void> {
  const docs = await DeviceToken.find({ subjectId: customerId, subjectType: 'customer' })
    .select('token')
    .lean();
  await sendToTokens(
    docs.map((d) => d.token),
    {
      title: payload.title,
      body: payload.body,
      channelId: 'customer_updates',
      data: {
        portal: 'customer',
        ...(payload.orderId ? { orderId: payload.orderId } : {}),
        ...(payload.status ? { status: payload.status } : {}),
      },
    }
  );
}

export async function sendPushToStorePartners(
  storeId: string,
  payload: { title: string; body: string; orderId?: string }
): Promise<void> {
  const staff = await StaffUser.find({ storeIds: storeId, isActive: true }).select('_id').lean();
  if (staff.length === 0) return;
  const ids = staff.map((s) => s._id.toString());
  const docs = await DeviceToken.find({ subjectId: { $in: ids }, subjectType: 'partner' })
    .select('token')
    .lean();
  await sendToTokens(
    docs.map((d) => d.token),
    {
      title: payload.title,
      body: payload.body,
      channelId: 'partner_orders',
      data: {
        portal: 'partner',
        ...(payload.orderId ? { orderId: payload.orderId } : {}),
      },
    }
  );
}

export async function sendPushToRider(
  riderId: string,
  payload: { title: string; body: string; orderId?: string; offerId?: string }
): Promise<void> {
  const docs = await DeviceToken.find({ subjectId: riderId, subjectType: 'rider' })
    .select('token')
    .lean();
  await sendToTokens(
    docs.map((d) => d.token),
    {
      title: payload.title,
      body: payload.body,
      channelId: 'rider_offers',
      data: {
        portal: 'rider',
        ...(payload.orderId ? { orderId: payload.orderId } : {}),
        ...(payload.offerId ? { offerId: payload.offerId } : {}),
      },
    }
  );
}
