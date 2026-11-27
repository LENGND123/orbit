const { createHash, randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');

const sessionAge = 7 * 86400000;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const sign = (id, kind, expiresIn) =>
  jwt.sign({ kind }, process.env.JWT_SECRET, {
    subject: String(id),
    jwtid: randomUUID(),
    issuer: 'orbit',
    algorithm: 'HS256',
    expiresIn,
  });
const verify = (value, kind) => {
  const token = jwt.verify(value, process.env.JWT_SECRET, {
    issuer: 'orbit',
    algorithms: ['HS256'],
  });
  if (token.kind !== kind) throw new Error('Invalid token type');
  return token.sub;
};

module.exports = { hash, sign, verify, sessionAge };
