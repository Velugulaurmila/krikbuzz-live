/**
 * Pure cricket scoring, overs, run-rate, and prediction bucket helpers.
 */

export function formatOvers(legalBalls) {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

export function calculateRunRate(totalRuns, legalBalls) {
  if (legalBalls <= 0) return '0.00';
  const overs = legalBalls / 6;
  return (totalRuns / overs).toFixed(2);
}

export function computeScorecard(balls) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const b of balls) {
    runs += (b.runs || 0) + (b.extras || 0);
    if (b.is_wicket) wickets += 1;
    if (b.is_legal) legalBalls += 1;
  }

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
  };
}

export function getOverBucket(overRuns) {
  if (overRuns <= 5) return '0-5';
  if (overRuns <= 10) return '6-10';
  return '11+';
}

const BUCKET_ORDER = ['0-5', '6-10', '11+'];

export function scorePrediction(predictedBucket, actualBucket) {
  if (predictedBucket === actualBucket) return 10;
  const diff = Math.abs(BUCKET_ORDER.indexOf(predictedBucket) - BUCKET_ORDER.indexOf(actualBucket));
  return diff === 1 ? 3 : 0;
}
