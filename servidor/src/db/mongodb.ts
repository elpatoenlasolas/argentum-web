import mongoose from 'mongoose';
import type { MongoClient } from 'mongodb';

const MONGO_URL = process.env.MONGO_URL ?? 'mongodb://localhost:27017/aoweb';

let connected = false;

let _resolveClient!: (client: MongoClient) => void;
let _rejectClient!: (err: unknown) => void;
export const clientPromise: Promise<MongoClient> = new Promise((res, rej) => {
  _resolveClient = res;
  _rejectClient = rej;
});
// Prevent Node from treating an unhandled rejection before dbConnect is called
clientPromise.catch(() => {});

export async function dbConnect(retries = 5, delayMs = 2000): Promise<void> {
  if (connected) return;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(MONGO_URL);
      connected = true;
      _resolveClient(mongoose.connection.client as MongoClient);
      return;
    } catch (err) {
      if (attempt === retries) {
        _rejectClient(err);
        throw err;
      }
      console.warn(`[MongoDB] Intento ${attempt}/${retries} falló, reintentando en ${delayMs}ms...`);
      await new Promise(res => setTimeout(res, delayMs));
    }
  }
}
