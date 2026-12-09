import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTOGRAM_BINS,
  MAX_WIDTH_DECADES,
  buildShareText,
  computeCalibrationProfile,
  computeHistogramBin,
  computeMissTimeFactor,
  computeStreakFromCompletedDays,
  computeTimeFactor,
  estimateHistogramMedian,
  formatAxisTick,
  formatDisplayNumber,
  generateLogTicks,
  logPercentToValue,
  parseNumberInput,
  roundToSignificantDigits,
  scoreEstimate,
} from '../shared/scoring.ts';
import {
  QUESTIONS_PER_DAY,
  QUESTION_BANK,
  TOTAL_BANK_DAYS,
  getQuestionsForDay,
  normalizeBankDay,
  toPublicQuestion,
} from '../shared/questions.ts';
import { evaluateFermiExpression } from '../shared/mathExpr.ts';

void describe('scoreEstimate — continuous log-distance scoring (w = 0.5)', () => {
  // L = 100, H = 100 * 10^0.5 => w = 0.5 exactly, base = 100 - 15 = 85
  const L = 100;
  const H = 100 * Math.sqrt(10); // ~316.227766
  const T_HIT = 200;

  void it('hit with p = 0.8 => 112', () => {
    // base = 85, mult = 1 + log2(1.25) = 1.321928 => 112.36 => 112
    const result = scoreEstimate({
      low: L,
      high: H,
      truth: T_HIT,
      prevCount: 8,
      prevHits: 7,
    });
    assert.equal(result.hit, true);
    assert.equal(result.closeness, 1);
    assert.ok(Math.abs(result.priorHitRate - 0.8) < 1e-12);
    assert.equal(result.score, 112);
  });

  void it('hit with p = 0.1 => 340', () => {
    // base = 85, mult = 4 => 340
    const result = scoreEstimate({
      low: L,
      high: H,
      truth: T_HIT,
      prevCount: 8,
      prevHits: 0,
    });
    assert.equal(result.hit, true);
    assert.ok(Math.abs(result.priorHitRate - 0.1) < 1e-12);
    assert.equal(result.multiplier, 4);
    assert.equal(result.score, 340);
  });

  void it('far miss with d = 1, p = 0.8 => -16', () => {
    // closeness = exp(-1/0.08) ≈ 3.7e-6 (negligible), penalty = 20 => -16
    const result = scoreEstimate({
      low: L,
      high: H,
      truth: 10,
      prevCount: 8,
      prevHits: 7,
    });
    assert.equal(result.hit, false);
    assert.ok(Math.abs(result.distanceDecades - 1) < 1e-12);
    assert.equal(result.score, -16);
  });

  void it('far miss with d = 1, p = 0.1 => -5', () => {
    const result = scoreEstimate({
      low: L,
      high: H,
      truth: H * 10,
      prevCount: 8,
      prevHits: 0,
    });
    assert.equal(result.hit, false);
    assert.ok(Math.abs(result.distanceDecades - 1) < 1e-12);
    assert.equal(result.score, -5);
  });

  void it('first-ever player (n = 0, hits = 0) has p = 0.5 => multiplier 2', () => {
    const result = scoreEstimate({
      low: L,
      high: H,
      truth: T_HIT,
      prevCount: 0,
      prevHits: 0,
    });
    assert.equal(result.hit, true);
    assert.equal(result.priorHitRate, 0.5);
    assert.equal(result.multiplier, 2);
    assert.equal(result.score, 170); // 85 * 2
  });
});

void describe('scoreEstimate — continuous near-miss fairness & anti-exploit', () => {
  void it('rewards narrow near-miss [160, 180] over spray-and-pray [10, 10000] on T = 206', () => {
    const tightHit = scoreEstimate({
      low: 180,
      high: 230,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });
    const veryCloseMiss = scoreEstimate({
      low: 180,
      high: 196,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });
    const closeMiss = scoreEstimate({
      low: 160,
      high: 180,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });
    const maxWideHit = scoreEstimate({
      low: 10,
      high: 10000,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });
    const farMiss = scoreEstimate({
      low: 10,
      high: 20,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });

    assert.equal(tightHit.score, 194);
    assert.equal(veryCloseMiss.score, 151);
    assert.equal(closeMiss.score, 94);
    assert.equal(maxWideHit.score, 20);
    assert.equal(farMiss.score, -13);

    // Strict intuitive fairness ordering
    assert.ok(tightHit.score > veryCloseMiss.score);
    assert.ok(veryCloseMiss.score > closeMiss.score);
    assert.ok(closeMiss.score > maxWideHit.score);
    assert.ok(maxWideHit.score > farMiss.score);
    // Hit flag remains strictly true only when truth is inside [L, H]
    assert.equal(closeMiss.hit, false);
    assert.equal(maxWideHit.hit, true);
  });

  void it('has zero cliff at the boundary (d -> 0+ approaches hit score continuously)', () => {
    const exactBoundaryHit = scoreEstimate({
      low: 100,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });
    const tinyOutside = scoreEstimate({
      low: 100,
      high: 205.99,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });
    assert.equal(exactBoundaryHit.hit, true);
    assert.equal(tinyOutside.hit, false);
    assert.ok(Math.abs(exactBoundaryHit.score - tinyOutside.score) <= 1);
  });

  void it('is incentive-compatible: honest interval beats w = 0 point guess and w = 3 max width', () => {
    // Player whose true uncertainty is Uniform[-0.25, +0.25] decades (span = 0.50)
    const sampleExpected = (w: number): number => {
      let sum = 0;
      const samples = 101;
      for (let i = 0; i < samples; i++) {
        const logErr = -0.25 + (0.5 * i) / (samples - 1);
        const truth = Math.pow(10, 3 + logErr);
        const low = Math.pow(10, 3 - w / 2);
        const high = Math.pow(10, 3 + w / 2);
        sum += scoreEstimate({ low, high, truth, prevCount: 0, prevHits: 0 }).score;
      }
      return sum / samples;
    };

    const honestAvg = sampleExpected(0.5);
    const pointGuessAvg = sampleExpected(0);
    const maxWideAvg = sampleExpected(3);

    assert.ok(honestAvg > pointGuessAvg * 2);
    assert.ok(honestAvg > maxWideAvg * 5);
  });
});

void describe('scoreEstimate — edge cases & invariants', () => {
  void it('supports exact point guess (L === H, w = 0)', () => {
    const hitRes = scoreEstimate({
      low: 206,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
    });
    assert.equal(hitRes.hit, true);
    assert.equal(hitRes.widthDecades, 0);
    assert.equal(hitRes.baseScore, 100);
    assert.equal(hitRes.score, 200);

    const missRes = scoreEstimate({
      low: 100,
      high: 100,
      truth: 1000,
      prevCount: 0,
      prevHits: 0,
    });
    assert.equal(missRes.hit, false);
    assert.equal(missRes.penalty, 30);
    assert.equal(missRes.score, -15);
  });

  void it('enforces base = 10 floor at maximum 3-decade width', () => {
    const res = scoreEstimate({
      low: 1,
      high: 1000,
      truth: 50,
      prevCount: 0,
      prevHits: 0,
    });
    assert.equal(res.hit, true);
    assert.equal(res.baseScore, 10);
    assert.equal(res.score, 20);
  });

  void it('handles very large numbers like Rubik cube positions (4.3e19)', () => {
    const res = scoreEstimate({
      low: 1e19,
      high: 1e20,
      truth: 43252003274489856000,
      prevCount: 10,
      prevHits: 2,
    });
    assert.equal(res.hit, true);
    assert.ok(res.score > 100);
  });

  void it('rejects width > 3 decades, non-positive bounds, and low > high', () => {
    assert.throws(() =>
      scoreEstimate({ low: 1, high: 2000, truth: 50, prevCount: 0, prevHits: 0 })
    );
    assert.throws(() =>
      scoreEstimate({ low: 0, high: 10, truth: 5, prevCount: 0, prevHits: 0 })
    );
    assert.throws(() =>
      scoreEstimate({ low: 100, high: 50, truth: 75, prevCount: 0, prevHits: 0 })
    );
  });
});

void describe('histogram, formatting & parsing helpers', () => {
  void it('computes geometric midpoint bin cleanly across bounds', () => {
    assert.equal(computeHistogramBin(1e3, 1e3, 1e3, 1e7, 24), 0);
    assert.equal(computeHistogramBin(1e7, 1e7, 1e3, 1e7, 24), 23);
    assert.equal(computeHistogramBin(1e4, 1e6, 1e3, 1e7, 24), 12);
  });

  void it('returns null median on empty histogram and estimates median on populated histogram', () => {
    const empty = new Array<number>(HISTOGRAM_BINS).fill(0);
    assert.equal(estimateHistogramMedian(empty, 1e3, 1e7), null);

    const bins = new Array<number>(HISTOGRAM_BINS).fill(0);
    bins[12] = 5;
    const median = estimateHistogramMedian(bins, 1e3, 1e7);
    assert.ok(median !== null && median > 1e5 && median < 2e5);
  });

  void it('parses human-friendly numeric inputs', () => {
    assert.equal(parseNumberInput('384,400'), 384400);
    assert.equal(parseNumberInput('2.5M'), 2500000);
    assert.equal(parseNumberInput('4.3e19'), 4.3e19);
    assert.equal(parseNumberInput('10^6'), 1e6);
    assert.equal(parseNumberInput('0.1'), 0.1);
    assert.equal(parseNumberInput('-5'), null);
    assert.equal(parseNumberInput('abc'), null);
  });

  void it('formats scientific and regular numbers cleanly', () => {
    assert.equal(formatDisplayNumber(384400), '384,400');
    assert.ok(formatDisplayNumber(4.325e19).includes('10¹⁹'));
  });

  void it('formats compact axis ticks and caps tick count to avoid mobile overlap', () => {
    assert.equal(formatAxisTick(1e3), '1k');
    assert.equal(formatAxisTick(1e5), '100k');
    assert.equal(formatAxisTick(1e6), '1M');
    assert.equal(formatAxisTick(1e9), '1B');
    assert.equal(formatAxisTick(1e12), '10¹²');
    assert.equal(formatAxisTick(0.01), '0.01');

    for (const q of QUESTION_BANK) {
      const ticks = generateLogTicks(q.sliderMin, q.sliderMax, 5);
      assert.ok(
        ticks.length >= 2 && ticks.length <= 5,
        `${q.id} produced ${ticks.length} ticks`
      );
    }
  });

  void it('builds share text matching brief format', () => {
    const text = buildShareText({
      puzzleNumber: 4,
      totalScore: 512,
      hitsCount: 5,
      totalQuestions: 7,
      streakCurrent: 1,
      orderedReveals: [],
    });
    assert.equal(text, 'Fermi Daily #4 · +512 pts · 5/7 on target');

    const catchUpText = buildShareText({
      puzzleNumber: 2,
      totalScore: 240,
      hitsCount: 4,
      totalQuestions: 7,
      streakCurrent: 3,
      orderedReveals: [],
      isLate: true,
    });
    assert.equal(
      catchUpText,
      'Fermi Daily #2 (Catch-up) · +240 pts · 4/7 on target · 3-day streak'
    );
  });
});

void describe('question bank integrity', () => {
  void it('has 7 days × 7 valid unique questions (49 total) with truth strictly inside slider bounds', () => {
    assert.equal(TOTAL_BANK_DAYS, 7);
    assert.equal(QUESTIONS_PER_DAY, 7);
    assert.equal(QUESTION_BANK.length, TOTAL_BANK_DAYS * QUESTIONS_PER_DAY);

    const seenIds = new Set<string>();
    for (let day = 1; day <= TOTAL_BANK_DAYS; day++) {
      const qs = getQuestionsForDay(day);
      assert.equal(qs.length, QUESTIONS_PER_DAY);
      for (const q of qs) {
        assert.ok(!seenIds.has(q.id), `Duplicate question id: ${q.id}`);
        seenIds.add(q.id);
        assert.ok(q.sliderMin > 0 && q.sliderMax > q.sliderMin);
        assert.ok(
          q.truth >= q.sliderMin && q.truth <= q.sliderMax,
          `${q.id} truth ${q.truth} out of slider bounds`
        );
        assert.ok(q.source.trim().length > 0);
        assert.ok(q.fermiHint.trim().length > 0);
        const pub = toPublicQuestion(q) as Record<string, unknown>;
        assert.equal(pub.truth, undefined);
        assert.equal(pub.fermiHint, undefined);
      }
    }
    assert.equal(normalizeBankDay(8), 1);
    assert.equal(normalizeBankDay(14), 7);
  });
});

void describe('catch-up (late-play) asymmetric scoring & order-independent streaks', () => {
  const L = 100;
  const H = 100 * Math.sqrt(10); // w = 0.5

  void it('halves positive scores and doubles negative penalties when isLate is true', () => {
    const lateHitHard = scoreEstimate({
      low: L,
      high: H,
      truth: 200,
      prevCount: 8,
      prevHits: 0,
      isLate: true,
    });
    assert.equal(lateHitHard.isLate, true);
    assert.equal(lateHitHard.rawScore, 340);
    assert.equal(lateHitHard.score, 170);

    const lateHitEasy = scoreEstimate({
      low: L,
      high: H,
      truth: 200,
      prevCount: 8,
      prevHits: 7,
      isLate: true,
    });
    assert.equal(lateHitEasy.rawScore, 112);
    assert.equal(lateHitEasy.score, 56);

    const lateFarMissEasy = scoreEstimate({
      low: L,
      high: H,
      truth: 10,
      prevCount: 8,
      prevHits: 7,
      isLate: true,
    });
    assert.equal(lateFarMissEasy.rawScore, -16);
    assert.equal(lateFarMissEasy.score, -32);

    const lateFarMissHard = scoreEstimate({
      low: L,
      high: H,
      truth: H * 10,
      prevCount: 8,
      prevHits: 0,
      isLate: true,
    });
    assert.equal(lateFarMissHard.rawScore, -5);
    assert.equal(lateFarMissHard.score, -10);
  });

  void it('computes consecutive streaks deterministically regardless of catch-up completion order', () => {
    // Completed Wed (#3) first
    const step1 = computeStreakFromCompletedDays([3], 3);
    assert.equal(step1.current, 1);
    assert.equal(step1.best, 1);

    // Then caught up Tue (#2)
    const step2 = computeStreakFromCompletedDays([3, 2], 3);
    assert.equal(step2.current, 2);
    assert.equal(step2.best, 2);

    // Then caught up Mon (#1)
    const step3 = computeStreakFromCompletedDays([3, 2, 1], 3);
    assert.equal(step3.current, 3);
    assert.equal(step3.best, 3);
    assert.equal(step3.completedDays, 3);

    // On Thu (#4) before playing today, streak from #1-#3 is still alive
    const thuMorning = computeStreakFromCompletedDays([1, 2, 3], 4);
    assert.equal(thuMorning.current, 3);

    // On Fri (#5) with Thu (#4) skipped, current streak is 0 until Thu is caught up
    const friGap = computeStreakFromCompletedDays([1, 2, 3], 5);
    assert.equal(friGap.current, 0);
    assert.equal(friGap.best, 3);
  });

  void it('applies symmetric soft timer (0-30s 1x, 30-90s +score to 0.5x & -miss to 2x, uncapped with catch-up)', () => {
    assert.equal(computeTimeFactor(0), 1);
    assert.equal(computeTimeFactor(30), 1);
    assert.equal(computeTimeFactor(45), 0.875);
    assert.equal(computeTimeFactor(60), 0.75);
    assert.equal(computeTimeFactor(90), 0.5);
    assert.equal(computeTimeFactor(300), 0.5);

    assert.equal(computeMissTimeFactor(0), 1);
    assert.equal(computeMissTimeFactor(30), 1);
    assert.equal(computeMissTimeFactor(60), 1.5);
    assert.equal(computeMissTimeFactor(90), 2);
    assert.equal(computeMissTimeFactor(300), 2);

    // Exact point hit (L=H=206, n=0, hits=0) => rawScore = +200
    const fast = scoreEstimate({
      low: 206,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
      elapsedSeconds: 25,
    });
    assert.equal(fast.rawScore, 200);
    assert.equal(fast.timeFactor, 1);
    assert.equal(fast.score, 200);

    const mid = scoreEstimate({
      low: 206,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
      elapsedSeconds: 60,
    });
    assert.equal(mid.timeFactor, 0.75);
    assert.equal(mid.score, 150);

    const slow = scoreEstimate({
      low: 206,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
      elapsedSeconds: 120,
    });
    assert.equal(slow.timeFactor, 0.5);
    assert.equal(slow.score, 100);

    // Combined soft timer (60s => 0.75x) + catch-up (0.5x): 200 -> 150 -> 75
    const slowCatchUp = scoreEstimate({
      low: 206,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
      elapsedSeconds: 60,
      isLate: true,
    });
    assert.equal(slowCatchUp.score, 75);

    // Negative miss scales symmetrically 1.0x -> 2.0x over 30..90s
    const midMiss = scoreEstimate({
      low: L,
      high: H,
      truth: 10,
      prevCount: 8,
      prevHits: 7,
      elapsedSeconds: 60,
    });
    assert.equal(midMiss.rawScore, -16);
    assert.equal(midMiss.timeFactor, 1.5);
    assert.equal(midMiss.score, -24);

    const slowMiss = scoreEstimate({
      low: L,
      high: H,
      truth: 10,
      prevCount: 8,
      prevHits: 7,
      elapsedSeconds: 120,
    });
    assert.equal(slowMiss.rawScore, -16);
    assert.equal(slowMiss.timeFactor, 2);
    assert.equal(slowMiss.score, -32);

    // Uncapped stacking with catch-up ×2: -16 * 1.5 * 2 = -48, -16 * 2 * 2 = -64
    const midCatchUpMiss = scoreEstimate({
      low: L,
      high: H,
      truth: 10,
      prevCount: 8,
      prevHits: 7,
      elapsedSeconds: 60,
      isLate: true,
    });
    assert.equal(midCatchUpMiss.score, -48);

    const slowCatchUpMiss = scoreEstimate({
      low: L,
      high: H,
      truth: 10,
      prevCount: 8,
      prevHits: 7,
      elapsedSeconds: 120,
      isLate: true,
    });
    assert.equal(slowCatchUpMiss.score, -64);
  });
});

void describe('evaluateFermiExpression — safe scratchpad parser', () => {
  void it('evaluates arithmetic precedence, parentheses, exponents, scientific & SI notation', () => {
    assert.equal(evaluateFermiExpression('50 * 25 * 2 * 1000'), 2500000);
    assert.equal(evaluateFermiExpression('150M / 300k'), 500);
    assert.equal(evaluateFermiExpression('3e5 / 4e4'), 7.5);
    assert.equal(evaluateFermiExpression('30 × 12,742'), 382260);
    assert.equal(evaluateFermiExpression('(2 + 3) * 4'), 20);
    assert.equal(evaluateFermiExpression('2^3^2'), 512);
    assert.equal(evaluateFermiExpression('10^-2'), 0.01);
  });

  void it('rejects invalid syntax, division by zero, and disallowed characters safely', () => {
    assert.equal(evaluateFermiExpression(''), null);
    assert.equal(evaluateFermiExpression('1 / 0'), null);
    assert.equal(evaluateFermiExpression('10^1000'), null);
    assert.equal(evaluateFermiExpression('((1 + 2)'), null);
    assert.equal(evaluateFermiExpression('alert(1)'), null);
  });
});

void describe('computeCalibrationProfile & share standing', () => {
  void it('classifies calibrating, overconfident, cautious, well-calibrated & bias direction', () => {
    const early = computeCalibrationProfile({
      totalAnswered: 2,
      totalHits: 1,
      sumWidth: 1.2,
      sumSignedBias: -0.4,
    });
    assert.equal(early.label, 'Calibrating');

    const overconfident = computeCalibrationProfile({
      totalAnswered: 6,
      totalHits: 2,
      sumWidth: 2.4,
      sumSignedBias: -1.8,
    });
    assert.equal(overconfident.label, 'Overconfident');
    assert.equal(overconfident.biasDirection, 'low');

    const cautious = computeCalibrationProfile({
      totalAnswered: 4,
      totalHits: 4,
      sumWidth: 8.0,
      sumSignedBias: 1.2,
    });
    assert.equal(cautious.label, 'Cautious');
    assert.equal(cautious.biasDirection, 'high');

    const calibrated = computeCalibrationProfile({
      totalAnswered: 6,
      totalHits: 4,
      sumWidth: 4.2,
      sumSignedBias: 0.1,
    });
    assert.equal(calibrated.label, 'Well-calibrated');
    assert.equal(calibrated.biasDirection, 'balanced');
  });

  void it('appends Top X% to share text only when >= 3 players are ranked', () => {
    const smallCrowd = buildShareText({
      puzzleNumber: 1,
      totalScore: 400,
      hitsCount: 2,
      totalQuestions: 3,
      streakCurrent: 1,
      orderedReveals: [],
      dailyStanding: { rank: 1, totalPlayers: 2, topPercent: 50 },
    });
    assert.ok(!smallCrowd.includes('Top'));

    const realCrowd = buildShareText({
      puzzleNumber: 1,
      totalScore: 400,
      hitsCount: 2,
      totalQuestions: 3,
      streakCurrent: 2,
      orderedReveals: [],
      dailyStanding: { rank: 2, totalPlayers: 30, topPercent: 7 },
    });
    assert.ok(realCrowd.includes('Top 7%'));
    assert.ok(realCrowd.includes('2-day streak'));
  });
});

void describe('multi-player crowd dynamics & slider invariants', () => {
  void it('evolves p strictly from previous submissions and keeps earlier scores frozen', () => {
    let prevCount = 0;
    let prevHits = 0;
    const L = 100;
    const H = 100 * Math.sqrt(10); // w = 0.5

    const p1 = scoreEstimate({ low: L, high: H, truth: 200, prevCount, prevHits });
    assert.equal(p1.score, 170); // p = 0.50 -> 2.00x
    prevCount += 1;
    prevHits += 1;

    const p2 = scoreEstimate({ low: L, high: H, truth: 200, prevCount, prevHits });
    assert.equal(p2.score, 135); // p = 2/3 -> 1.585x
    prevCount += 1;
    prevHits += 1;

    const p3 = scoreEstimate({ low: L, high: H, truth: 10, prevCount, prevHits });
    assert.equal(p3.hit, false);
    assert.equal(p3.score, -15);
    prevCount += 1;

    const p4 = scoreEstimate({ low: L, high: H, truth: 10, prevCount, prevHits });
    assert.equal(p4.hit, false);
    assert.equal(p4.score, -12);
    prevCount += 1;

    const p5 = scoreEstimate({ low: L, high: H, truth: 200, prevCount, prevHits });
    assert.equal(p5.score, 170); // p = 3/6 = 0.50 -> 2.00x
  });

  void it('differentiates identical width hits across easy, medium, and hard crowds', () => {
    const L = 100;
    const H = 100 * Math.sqrt(10); // w = 0.5
    const easy = scoreEstimate({ low: L, high: H, truth: 200, prevCount: 20, prevHits: 18 });
    const medium = scoreEstimate({ low: L, high: H, truth: 200, prevCount: 20, prevHits: 10 });
    const hard = scoreEstimate({ low: L, high: H, truth: 200, prevCount: 20, prevHits: 1 });

    assert.ok(hard.score > medium.score && medium.score > easy.score);
    assert.equal(easy.score, 103);
    assert.equal(medium.score, 170);
    assert.equal(hard.score, 340);
  });

  void it('penalizes narrow far misses more harshly than wide misses at equal distance', () => {
    const scores = [0, 0.5, 1, 2, 3].map((w) =>
      scoreEstimate({
        low: 100,
        high: 100 * Math.pow(10, w),
        truth: 10, // d = 1
        prevCount: 8,
        prevHits: 7,
      }).score
    );
    for (let i = 1; i < scores.length; i++) {
      assert.ok(
        (scores[i] ?? 0) > (scores[i - 1] ?? 0),
        `Expected wider miss score ${scores[i]} > narrower miss score ${scores[i - 1]}`
      );
    }
  });

  void it('never exceeds 3-decade cap across slider quantization positions on all 49 questions', () => {
    for (const q of QUESTION_BANK) {
      const minLog = Math.log10(q.sliderMin);
      const maxLog = Math.log10(q.sliderMax);
      const maxWPct = (MAX_WIDTH_DECADES / (maxLog - minLog)) * 100;

      for (let p1 = 0; p1 <= 100; p1 += 2.5) {
        const p2 = Math.min(100, p1 + maxWPct);
        const low = Math.min(
          q.sliderMax,
          Math.max(q.sliderMin, logPercentToValue(p1, q.sliderMin, q.sliderMax))
        );
        let high = Math.min(
          q.sliderMax,
          Math.max(low, logPercentToValue(p2, q.sliderMin, q.sliderMax))
        );
        if (Math.log10(high / low) > MAX_WIDTH_DECADES) {
          high = roundToSignificantDigits(
            Math.min(q.sliderMax, low * Math.pow(10, MAX_WIDTH_DECADES)),
            3
          );
        }
        const res = scoreEstimate({
          low,
          high,
          truth: q.truth,
          prevCount: 5,
          prevHits: 2,
        });
        assert.ok(res.widthDecades <= MAX_WIDTH_DECADES);
      }
    }
  });
});

void describe('adversarial fuzzing & boundary stress tests', () => {
  void it('rejects NaN, Infinity, negative prevCount, and prevHits > prevCount', () => {
    const badInputs = [
      { low: NaN, high: 10, truth: 5, prevCount: 0, prevHits: 0 },
      { low: 1, high: Infinity, truth: 5, prevCount: 0, prevHits: 0 },
      { low: 1, high: 10, truth: -5, prevCount: 0, prevHits: 0 },
      { low: 1, high: 10, truth: 5, prevCount: -1, prevHits: 0 },
      { low: 1, high: 10, truth: 5, prevCount: 3, prevHits: 4 },
      { low: 1, high: 10, truth: 5, prevCount: 1.5, prevHits: 1 },
    ];
    for (const input of badInputs) {
      assert.throws(() => scoreEstimate(input), RangeError);
    }
  });

  void it('handles negative/NaN elapsedSeconds and zero scores without -0 artifacts', () => {
    const negTime = scoreEstimate({
      low: 206,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
      elapsedSeconds: -42,
    });
    assert.equal(negTime.elapsedSeconds, 0);
    assert.equal(negTime.timeFactor, 1);
    assert.equal(negTime.score, 200);

    const nanTime = scoreEstimate({
      low: 206,
      high: 206,
      truth: 206,
      prevCount: 0,
      prevHits: 0,
      elapsedSeconds: Number.NaN,
    });
    assert.equal(nanTime.elapsedSeconds, 0);
    assert.equal(nanTime.timeFactor, 1);
  });

  void it('blocks injection, overflow, and malformed syntax in evaluateFermiExpression', () => {
    const hostile = [
      'constructor',
      '__proto__',
      'process.exit(1)',
      'Function("return 1")()',
      '9^9^9',
      '10^9999',
      '((((1+2))',
      '1 + * 2',
      '1..2 + 3',
      'Infinity',
      'NaN',
    ];
    for (const expr of hostile) {
      assert.equal(
        evaluateFermiExpression(expr),
        null,
        `Expected null for hostile/invalid expression: ${expr}`
      );
    }
    assert.equal(evaluateFermiExpression('  100 ÷ 4 × 2  '), 50);
  });

  void it('formats 7-question share text into compact 2-line icon strip and supports week rollover streaks', () => {
    const mkReveal = (hit: boolean, score: number) => ({
      questionId: 'q',
      low: 10,
      high: 20,
      truth: 15,
      truthDisplay: '15',
      source: 'Test',
      fermiHint: 'Hint',
      submittedAt: 1,
      breakdown: {
        hit,
        widthDecades: 0.3,
        distanceDecades: hit ? 0 : 0.2,
        closeness: hit ? 1 : 0.1,
        priorHitRate: 0.5,
        baseScore: 91,
        multiplier: 2,
        penalty: hit ? 0 : 5,
        rawScore: score,
        elapsedSeconds: 12,
        timeFactor: 1,
        isLate: false,
        score,
      },
      community: {
        priorCount: 0,
        priorHits: 0,
        totalCount: 1,
        totalHits: hit ? 1 : 0,
        histogramBins: [],
        medianEstimate: null,
      },
    });

    const reveals = [
      mkReveal(true, 180),
      mkReveal(true, 150),
      mkReveal(false, 25),
      mkReveal(false, -12),
      mkReveal(true, 120),
      mkReveal(true, 110),
      mkReveal(true, 140),
    ];

    const share = buildShareText({
      puzzleNumber: 8,
      totalScore: 713,
      hitsCount: 5,
      totalQuestions: 7,
      streakCurrent: 4,
      orderedReveals: reveals,
    });
    const lines = share.split('\n');
    assert.equal(lines.length, 2);
    assert.equal(lines[1], '🎯🎯≈✕🎯🎯🎯 (Q1–Q7)');

    const rollover = computeStreakFromCompletedDays([5, 6, 7, 8, 8, 0, -2], 8);
    assert.equal(rollover.current, 4);
    assert.equal(rollover.best, 4);
    assert.equal(rollover.completedDays, 4);
  });

  void it('produces clean, unique, strictly increasing axis ticks for all 49 questions', () => {
    for (const q of QUESTION_BANK) {
      const ticks = generateLogTicks(q.sliderMin, q.sliderMax, 5);
      assert.ok(ticks.length >= 2 && ticks.length <= 5, q.id);
      for (let i = 0; i < ticks.length; i++) {
        const label = formatAxisTick(ticks[i] ?? 0);
        assert.ok(label.length > 0 && label !== '—', `${q.id} tick ${i}`);
        if (i > 0) {
          assert.ok((ticks[i] ?? 0) > (ticks[i - 1] ?? 0), `${q.id} monotonic`);
        }
      }
    }
  });
});
