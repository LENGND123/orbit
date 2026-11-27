const { Schema, model } = require('mongoose');

const user = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true, select: false },
    resetHash: { type: String, select: false },
    resetUntil: Date,
    notifications: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const session = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    hash: { type: String, unique: true, required: true },
    expires: { type: Date, expires: 0 },
  },
  { timestamps: true },
);

exports.User = model('User', user);
exports.Session = model('Session', session);
