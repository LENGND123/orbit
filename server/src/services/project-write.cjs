const pending = new Map();

exports.serialize = (handler) => async (req, res) => {
  const key = req.project.id;
  const previous = pending.get(key) || Promise.resolve();
  const work = previous.then(() => handler(req, res));
  const next = work.catch(() => {});
  pending.set(key, next);
  try {
    return await work;
  } finally {
    if (pending.get(key) === next) pending.delete(key);
  }
};
