import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOvers,
  calculateRunRate,
  computeScorecard,
  getOverBucket,
  scorePrediction,
} from '../../src/services/scoring.js';

describe('Phase 2: Scoring & Overs Unit Tests', () => {
  it('formats overs correctly from legal balls', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(5), '0.5');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(14), '2.2');
  });

  it('calculates run rate correctly', () => {
    assert.equal(calculateRunRate(0, 0), '0.00');
    assert.equal(calculateRunRate(12, 6), '12.00');
    assert.equal(calculateRunRate(15, 12), '7.50');
  });

  it('wides and no-balls add runs but do not increment legal balls', () => {
    const balls = [
      { runs: 4, extras: 0, is_wicket: false, is_legal: true },
      { runs: 0, extras: 1, is_wicket: false, is_legal: false }, // wide
      { runs: 1, extras: 1, is_wicket: false, is_legal: false }, // no-ball + 1 run
      { runs: 0, extras: 0, is_wicket: true, is_legal: true },   // wicket
    ];
    const card = computeScorecard(balls);
    assert.equal(card.runs, 7);
    assert.equal(card.wickets, 1);
    assert.equal(card.legalBalls, 2);
    assert.equal(card.overs, '0.2');
    assert.equal(card.runRate, '21.00');
  });

  it('computes prediction buckets and scores exact (10) / neighbouring (3) / far (0)', () => {
    assert.equal(getOverBucket(0), '0-5');
    assert.equal(getOverBucket(5), '0-5');
    assert.equal(getOverBucket(6), '6-10');
    assert.equal(getOverBucket(10), '6-10');
    assert.equal(getOverBucket(11), '11+');

    assert.equal(scorePrediction('0-5', '0-5'), 10);
    assert.equal(scorePrediction('0-5', '6-10'), 3);
    assert.equal(scorePrediction('0-5', '11+'), 0);
    assert.equal(scorePrediction('6-10', '11+'), 3);
  });
});
