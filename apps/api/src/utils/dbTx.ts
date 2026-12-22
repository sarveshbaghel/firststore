import mongoose, { ClientSession } from 'mongoose';

/**
 * Runs work inside a MongoDB replica-set transaction when supported,
 * falling back cleanly on standalone mongod / MongoMemoryServer.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('Transaction numbers are only allowed on a replica set member') ||
      msg.includes('does not support retryable writes')
    ) {
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
