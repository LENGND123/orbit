const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app.cjs');
const { User, Session } = require('../src/models/auth.cjs');
const { hash } = require('../src/services/tokens.cjs');

const user = { id: '507f1f77bcf86cd799439011', name: 'Alex Chen', email: 'alex@example.com' };
const sessions = new Map();

beforeEach(() => {
  process.env.JWT_SECRET = 'test-only-key-used-to-sign-integration-test-tokens';
  sessions.clear();
  jest.spyOn(User, 'create').mockResolvedValue(user);
  jest.spyOn(User, 'findById').mockResolvedValue(user);
  jest
    .spyOn(Session, 'create')
    .mockImplementation(async (session) => sessions.set(session.hash, session));
  jest.spyOn(Session, 'findOneAndDelete').mockImplementation(async (query) => {
    const session = sessions.get(query.hash);
    sessions.delete(query.hash);
    return session;
  });
  jest.spyOn(Session, 'deleteOne').mockImplementation(async (query) => sessions.delete(query.hash));
});
afterEach(() => jest.restoreAllMocks());

test('validates registration and protects the account endpoint', async () => {
  await request(app).post('/api/v1/auth/register').send({ email: 'invalid' }).expect(400);
  await request(app).get('/api/v1/auth/me').expect(401);
  expect(User.create).toHaveBeenCalledTimes(0);
});

test('registers, authenticates, rotates the cookie and signs out', async () => {
  const created = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: user.name, email: user.email, password: 'correct horse battery' })
    .expect(201);
  const cookie = created.headers['set-cookie'][0];
  expect(cookie).toContain('HttpOnly');
  expect(await bcrypt.compare('correct horse battery', User.create.mock.calls[0][0].password)).toBe(
    true,
  );
  const account = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${created.body.data.access}`)
    .expect(200);
  expect(account.body.data).toEqual(user);
  const renewed = await request(app)
    .post('/api/v1/auth/refresh')
    .set('Cookie', cookie.split(';')[0])
    .expect(200);
  const replacement = renewed.headers['set-cookie'][0].split(';')[0];
  const previous = cookie.split(';')[0];
  expect(replacement).not.toBe(previous);
  expect(sessions.has(hash(previous.slice('orbit_refresh='.length)))).toBe(false);
  await request(app).post('/api/v1/auth/refresh').set('Cookie', previous).expect(401);
  await request(app).post('/api/v1/auth/logout').set('Cookie', replacement).expect(200);
  await request(app).post('/api/v1/auth/refresh').set('Cookie', replacement).expect(401);
});
