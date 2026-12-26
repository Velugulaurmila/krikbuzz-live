import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Phase 3: WS Replay & Deduplication Logic', () => {
  it('deduplicates and orders buffered balls after DB replay', () => {
    const dbMissed = [
      { type: 'ball', seq: 4 },
      { type: 'ball', seq: 5 },
    ];
    const liveBuffer = [
      { type: 'ball', seq: 5 }, // duplicate
      { type: 'ball', seq: 7 },
      { type: 'ball', seq: 6 }, // out of order
    ];

    let lastSentSeq = 3;
    const sent = [];

    for (const b of dbMissed) {
      if (b.seq > lastSentSeq) {
        lastSentSeq = b.seq;
        sent.push(b.seq);
      }
    }

    liveBuffer.sort((a, b) => a.seq - b.seq);
    for (const b of liveBuffer) {
      if (b.seq > lastSentSeq) {
        lastSentSeq = b.seq;
        sent.push(b.seq);
      }
    }

    assert.deepEqual(sent, [4, 5, 6, 7]);
  });
});
