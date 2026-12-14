const { ValidationError } = require('./errors');

function normalizePaging({ limit = 20, offset = 0 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ValidationError('limit must be an integer in [1, 100]');
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw new ValidationError('offset must be an integer >= 0');
  }
  return { limit, offset };
}

module.exports = { normalizePaging };