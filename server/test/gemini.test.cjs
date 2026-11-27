const { generate } = require('../src/services/gemini.cjs');

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'fake-provider-key';
  process.env.GEMINI_MODEL = 'test-model';
});
afterEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  jest.restoreAllMocks();
});

test.each([
  [
    'subtasks',
    { title: 'Release notes', description: 'Publish the changelog.' },
    { items: ['Draft the changelog'] },
  ],
  ['summary', { name: 'Release', tasks: [] }, { summary: 'The board has no tasks yet.' }],
])('validates a structured %s result', async (kind, source, payload) => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
    }),
  });
  await expect(generate(kind, source)).resolves.toEqual(payload);
  const [url, request] = fetch.mock.calls[0];
  expect(url).toBe(
    'https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent',
  );
  expect(request.headers['x-goog-api-key']).toBe('fake-provider-key');
  expect(JSON.parse(request.body).generationConfig.responseJsonSchema).toBeDefined();
});

test('handles missing credentials and invalid provider output', async () => {
  delete process.env.GEMINI_API_KEY;
  await expect(generate('summary', {})).rejects.toMatchObject({ status: 503 });
  process.env.GEMINI_API_KEY = 'fake-provider-key';
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue({ ok: true, json: async () => ({ candidates: [] }) });
  await expect(generate('summary', {})).rejects.toMatchObject({ status: 502 });
});
