import mongoose from 'mongoose';

const MONGO_URL = process.env.MONGO_URL ?? 'mongodb://localhost:27017/aoweb';

let connected = false;

export async function dbConnect(): Promise<void> {
  if (connected) return;
  await mongoose.connect(MONGO_URL);
  connected = true;
}
