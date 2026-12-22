import { Customer } from '../models/Customer';
import { getIO } from '../realtime/socket';

export interface NotificationMessage {
  channel: 'sms' | 'email' | 'push';
  to: string;
  subject?: string;
  body: string;
  at: Date;
}

class TestModeNotificationService {
  private outbox: NotificationMessage[] = [];

  async sendSms(phone: string, body: string): Promise<void> {
    this.outbox.push({ channel: 'sms', to: phone, body, at: new Date() });
  }

  async sendEmail(email: string, subject: string, body: string): Promise<void> {
    this.outbox.push({ channel: 'email', to: email, subject, body, at: new Date() });
  }

  async sendPush(targetId: string, subject: string, body: string): Promise<void> {
    this.outbox.push({ channel: 'push', to: targetId, subject, body, at: new Date() });
  }

  async notifyRestock(productId: string, productName: string): Promise<number> {
    const customers = await Customer.find({ notifyMeProducts: productId })
      .select('phone email')
      .limit(100)
      .lean();
    for (const c of customers) {
      await this.sendPush(
        c._id.toString(),
        `${productName} is back in stock!`,
        `Order ${productName} now on FirstStore for 10–15 min delivery.`
      );
      getIO()?.to(`customer:${c._id.toString()}`).emit('product:restocked', {
        productId,
        productName,
      });
    }
    if (customers.length > 0) {
      await Customer.updateMany(
        { notifyMeProducts: productId },
        { $pull: { notifyMeProducts: productId } }
      );
    }
    return customers.length;
  }

  getOutbox(): NotificationMessage[] {
    return this.outbox.slice(-50);
  }
}

export const notificationService = new TestModeNotificationService();
