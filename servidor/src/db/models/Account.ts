import mongoose, { Schema } from 'mongoose';

const AccountSchema = new Schema({
  name:          String,
  nameSanitized: String,
  password:      String,
  email:         String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.accounts ?? mongoose.model('accounts', AccountSchema);
