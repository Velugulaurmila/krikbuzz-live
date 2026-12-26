import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chatRateLimit } from '../../src/middleware/rateLimit.js';

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('Chat Rate Limit Unit Tests', () => {
  it('allows 5 messages in 10s and blocks the 6th with HTTP 429', () => {
    const req = { user: { id: `rate-test-${Date.now()}` } };
    for (let i = 0; i < 5; i++) {
      let nextCalled = false;
      const res = mockRes();
      chatRateLimit(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
    }

    let sixthNext = false;
    const res6 = mockRes();
    chatRateLimit(req, res6, () => {
      sixthNext = true;
    });
    assert.equal(sixthNext, false);
    assert.equal(res6.statusCode, 429);
  });
});
