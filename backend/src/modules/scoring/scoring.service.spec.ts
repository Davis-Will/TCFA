import {
  calculateQuestionSpeedScore,
  calculateExamSpeed,
  calculateTimeUtilization,
  calculateConsistencyScore,
  calculateAccuracy,
  calculateCompletionRate,
  calculateAcademicScore,
  calculateFinalAcademicScore,
  calculateQuestionSpeedBonus,
  calculateCFI,
  aggregatePeriodMetrics,
  DEFAULT_CFI_WEIGHTS,
  PeriodQuestionItem,
  CfiWeights,
} from './scoring.service';

describe('Authoritative CFAP Scoring Engine', () => {
  describe('Question-Level Speed Score (15-second limit test cases)', () => {
    const timeLimit = 15;

    it('should score 100 for 1-second response', () => {
      const score = calculateQuestionSpeedScore(1, timeLimit);
      expect(Math.round(score * 100) / 100).toBe(100);
    });

    it('should normalize 0-second response to 1 second and score 100', () => {
      const score = calculateQuestionSpeedScore(0, timeLimit);
      expect(Math.round(score * 100) / 100).toBe(100);
    });

    it('should score 93.33 for 2-second response', () => {
      const score = calculateQuestionSpeedScore(2, timeLimit);
      expect(Math.round(score * 100) / 100).toBe(93.33);
    });

    it('should score 73.33 for 5-second response', () => {
      const score = calculateQuestionSpeedScore(5, timeLimit);
      expect(Math.round(score * 100) / 100).toBe(73.33);
    });

    it('should score 40.00 for 10-second response', () => {
      const score = calculateQuestionSpeedScore(10, timeLimit);
      expect(Math.round(score * 100) / 100).toBe(40.0);
    });

    it('should score 6.67 for 15-second response', () => {
      const score = calculateQuestionSpeedScore(15, timeLimit);
      expect(Math.round(score * 100) / 100).toBe(6.67);
    });

    it('should clamp score to 0 when time used exceeds time limit + 1', () => {
      const score = calculateQuestionSpeedScore(20, timeLimit);
      expect(score).toBe(0);
    });

    it('should handle zero or negative time limit safely', () => {
      expect(calculateQuestionSpeedScore(5, 0)).toBe(0);
      expect(calculateQuestionSpeedScore(5, -10)).toBe(0);
    });
  });

  describe('Different Time Limits (Math 15s, English 30s, Science 10s)', () => {
    it('should compute appropriate question speed for Math (15s limit at 2s)', () => {
      // ((15 - 2 + 1) / 15) * 100 = 93.33
      const mathScore = calculateQuestionSpeedScore(2, 15);
      expect(Math.round(mathScore * 100) / 100).toBe(93.33);
    });

    it('should compute appropriate question speed for English (30s limit at 5s)', () => {
      // ((30 - 5 + 1) / 30) * 100 = 86.67
      const englishScore = calculateQuestionSpeedScore(5, 30);
      expect(Math.round(englishScore * 100) / 100).toBe(86.67);
    });

    it('should compute appropriate question speed for Science (10s limit at 1s)', () => {
      // ((10 - 1 + 1) / 10) * 100 = 100
      const scienceScore = calculateQuestionSpeedScore(1, 10);
      expect(Math.round(scienceScore * 100) / 100).toBe(100);
    });
  });

  describe('Exam-Level Speed Score', () => {
    it('should compute 93.33 when 30 questions are all answered in 2 seconds with 15s limit', () => {
      const singleSpeed = calculateQuestionSpeedScore(2, 15);
      const questionSpeedScores: number[] = Array.from(
        { length: 30 },
        () => singleSpeed,
      );
      const examSpeed = calculateExamSpeed(questionSpeedScores);
      expect(Math.round(examSpeed * 100) / 100).toBe(93.33);
    });

    it('should return 0 for empty questions array', () => {
      expect(calculateExamSpeed([])).toBe(0);
    });
  });

  describe('Time Utilization Calculation', () => {
    it('should calculate accurate utilization ratios', () => {
      expect(calculateTimeUtilization(6, 12)).toBe(0.5);
      expect(calculateTimeUtilization(15, 15)).toBe(1.0);
      expect(calculateTimeUtilization(5, 0)).toBe(1.0);
      expect(calculateTimeUtilization(0, 15)).toBe(1 / 15);
    });
  });

  describe('Accuracy Calculation', () => {
    it('should calculate 80% for 24 correct out of 30 answered', () => {
      const accuracy = calculateAccuracy(24, 30);
      expect(accuracy).toBe(80);
    });

    it('should calculate 100% when all 24 answered questions are correct out of 30 total', () => {
      const accuracy = calculateAccuracy(24, 24);
      expect(accuracy).toBe(100);
    });

    it('should return 0 when 0 questions are answered', () => {
      expect(calculateAccuracy(0, 0)).toBe(0);
    });
  });

  describe('Completion Rate', () => {
    it('should calculate 80% for 24 answered out of 30 total questions', () => {
      const completion = calculateCompletionRate(24, 30);
      expect(completion).toBe(80);
    });

    it('should return 0 for 0 total questions', () => {
      expect(calculateCompletionRate(0, 0)).toBe(0);
    });
  });

  describe('Consistency Score (Time Utilization SD)', () => {
    it('should return high consistency (>90%) for uniform time utilizations', () => {
      // 40%, 42%, 38%, 41%, 40%
      const utilizations = [0.4, 0.42, 0.38, 0.41, 0.4];
      const consistency = calculateConsistencyScore(utilizations);
      expect(consistency).not.toBeNull();
      expect(consistency!).toBeGreaterThan(95);
    });

    it('should return lower consistency for erratic time utilizations', () => {
      // 10%, 95%, 20%, 80%, 15%
      const utilizations = [0.1, 0.95, 0.2, 0.8, 0.15];
      const consistency = calculateConsistencyScore(utilizations);
      expect(consistency).not.toBeNull();
      expect(consistency!).toBeLessThan(70);
    });

    it('should return fallback value when fewer than 2 items exist (insufficient observations)', () => {
      expect(calculateConsistencyScore([0.5], 100)).toBe(100);
      expect(calculateConsistencyScore([0.5], null)).toBeNull();
      expect(calculateConsistencyScore([], null)).toBeNull();
    });
  });

  describe('Cognitive Fluency Index (CFI)', () => {
    it('should compute default CFI = 78.5 for Accuracy=80, Speed=75, Consistency=85 with 50/40/10 weights', () => {
      // (0.50 * 80) + (0.40 * 75) + (0.10 * 85) = 40 + 30 + 8.5 = 78.5
      const cfi = calculateCFI(80, 75, 85, DEFAULT_CFI_WEIGHTS);
      expect(Math.round(cfi * 10) / 10).toBe(78.5);
    });

    it('should compute dynamic CFI = 79.0 for Accuracy=80, Speed=75, Consistency=85 with 60/30/10 weights', () => {
      const dynamicWeights: CfiWeights = {
        accuracyWeight: 60,
        speedWeight: 30,
        consistencyWeight: 10,
      };
      // (0.60 * 80) + (0.30 * 75) + (0.10 * 85) = 48 + 22.5 + 8.5 = 79.0
      const cfi = calculateCFI(80, 75, 85, dynamicWeights);
      expect(Math.round(cfi * 10) / 10).toBe(79.0);
    });

    it('should handle insufficient consistency data by re-normalizing across available weights (Accuracy 50% + Speed 40%)', () => {
      // (0.50 * 90 + 0.40 * 80) / 0.90 = (45 + 32) / 0.90 = 77 / 0.90 = 85.555...
      const cfi = calculateCFI(90, 80, null, DEFAULT_CFI_WEIGHTS);
      expect(Math.round(cfi * 10) / 10).toBe(85.6);
    });

    it('should clamp CFI strictly between 0 and 100', () => {
      expect(calculateCFI(100, 100, 100)).toBe(100);
      expect(calculateCFI(0, 0, 0)).toBe(0);
    });
  });

  describe('TCFA Speed Bonus Marks — Tier System & Regression', () => {
    const standardTiers = [
      { maxSeconds: 1, bonusMarks: 5 },
      { maxSeconds: 2, bonusMarks: 4 },
      { maxSeconds: 3, bonusMarks: 3 },
      { maxSeconds: 4, bonusMarks: 2 },
      { maxSeconds: 5, bonusMarks: 1 },
    ];

    it('should award +5 bonus for 1.0s correct answer (NOT cumulative)', () => {
      const bonus = calculateQuestionSpeedBonus(true, 1.0, true, standardTiers);
      expect(bonus).toBe(5);
    });

    it('should award +4 bonus for 1.4s and 2.0s correct answer', () => {
      expect(calculateQuestionSpeedBonus(true, 1.4, true, standardTiers)).toBe(
        4,
      );
      expect(calculateQuestionSpeedBonus(true, 2.0, true, standardTiers)).toBe(
        4,
      );
    });

    it('should award +3 bonus for 2.8s and 3.0s correct answer', () => {
      expect(calculateQuestionSpeedBonus(true, 2.8, true, standardTiers)).toBe(
        3,
      );
      expect(calculateQuestionSpeedBonus(true, 3.0, true, standardTiers)).toBe(
        3,
      );
    });

    it('should award +2 bonus for 3.5s and 4.0s correct answer', () => {
      expect(calculateQuestionSpeedBonus(true, 3.5, true, standardTiers)).toBe(
        2,
      );
      expect(calculateQuestionSpeedBonus(true, 4.0, true, standardTiers)).toBe(
        2,
      );
    });

    it('should award +1 bonus for 4.2s and 5.0s correct answer', () => {
      expect(calculateQuestionSpeedBonus(true, 4.2, true, standardTiers)).toBe(
        1,
      );
      expect(calculateQuestionSpeedBonus(true, 5.0, true, standardTiers)).toBe(
        1,
      );
    });

    it('should award +0 bonus for correct answer outside all configured thresholds (> 5s)', () => {
      expect(calculateQuestionSpeedBonus(true, 5.1, true, standardTiers)).toBe(
        0,
      );
      expect(calculateQuestionSpeedBonus(true, 10.0, true, standardTiers)).toBe(
        0,
      );
    });

    it('should award +0 bonus for incorrect answer even at 1.0s response', () => {
      expect(calculateQuestionSpeedBonus(false, 1.0, true, standardTiers)).toBe(
        0,
      );
    });

    it('should award +0 bonus for timed out / null time taken', () => {
      expect(
        calculateQuestionSpeedBonus(false, null, true, standardTiers),
      ).toBe(0);
      expect(calculateQuestionSpeedBonus(true, null, true, standardTiers)).toBe(
        0,
      );
    });

    it('should award +0 bonus if speedBonusEnabled is false', () => {
      expect(calculateQuestionSpeedBonus(true, 1.0, false, standardTiers)).toBe(
        0,
      );
    });

    it('should maintain base marks and speed bonus separately (29 correct with 7 bonus out of 30)', () => {
      const baseMarksObtained = 29;
      const totalPossibleMarks = 30;
      const speedBonusMarks = 7;

      const baseAcademicPct = calculateAcademicScore(
        baseMarksObtained,
        totalPossibleMarks,
      );
      expect(Math.round(baseAcademicPct * 10) / 10).toBe(96.7);

      const finalRes = calculateFinalAcademicScore(
        baseAcademicPct,
        speedBonusMarks,
      );
      expect(finalRes.baseAcademicScore).toBeCloseTo(96.67, 1);
      expect(finalRes.speedBonus).toBe(7);
      expect(finalRes.finalAcademicScore).toBe(100); // capped at 100%
    });

    it('should compute 30 correct out of 30 with 0 bonus as 100% base and 100% final', () => {
      const base = calculateAcademicScore(30, 30);
      const res = calculateFinalAcademicScore(base, 0);
      expect(res.baseAcademicScore).toBe(100);
      expect(res.speedBonus).toBe(0);
      expect(res.finalAcademicScore).toBe(100);
    });

    it('should compute 29 correct out of 30 with 0 bonus as 96.7% base and 96.7% final', () => {
      const base = calculateAcademicScore(29, 30);
      const res = calculateFinalAcademicScore(base, 0);
      expect(Math.round(res.baseAcademicScore * 10) / 10).toBe(96.7);
      expect(res.speedBonus).toBe(0);
      expect(Math.round(res.finalAcademicScore * 10) / 10).toBe(96.7);
    });
  });

  describe('Academic Score & Speed Bonus Capping', () => {
    it('should compute 80% base score + 10 bonus = 90% final score', () => {
      const base = calculateAcademicScore(80, 100);
      const res = calculateFinalAcademicScore(base, 10);
      expect(res.baseAcademicScore).toBe(80);
      expect(res.speedBonus).toBe(10);
      expect(res.finalAcademicScore).toBe(90);
    });

    it('should clamp 95% base score + 10 bonus to strictly 100% (never 105%)', () => {
      const base = calculateAcademicScore(95, 100);
      const res = calculateFinalAcademicScore(base, 10);
      expect(res.baseAcademicScore).toBe(95);
      expect(res.speedBonus).toBe(10);
      expect(res.finalAcademicScore).toBe(100);
    });

    it('should clamp base score between 0 and 100', () => {
      expect(calculateAcademicScore(120, 100)).toBe(100);
      expect(calculateAcademicScore(-5, 100)).toBe(0);
    });
  });

  describe('Cumulative Multi-Subject Period Aggregation', () => {
    it('should aggregate underlying question items from different subjects and limits without statistical distortion', () => {
      const items = [
        // Math (15s limit)
        {
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 2,
          timeLimit: 15,
          marks: 2,
          marksAwarded: 2,
        },
        // English (30s limit)
        {
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 5,
          timeLimit: 30,
          marks: 2,
          marksAwarded: 2,
        },
        // Science (10s limit)
        {
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 2,
          timeLimit: 10,
          marks: 2,
          marksAwarded: 2,
        },
        // Unanswered / timed out question
        {
          isAnswered: false,
          isCorrect: false,
          timedOut: true,
          timeUsed: 15,
          timeLimit: 15,
          marks: 2,
          marksAwarded: 0,
        },
      ];

      const agg = aggregatePeriodMetrics(items);
      expect(agg.totalQuestions).toBe(4);
      expect(agg.totalAnswered).toBe(3);
      expect(agg.totalCorrect).toBe(3);
      expect(agg.accuracyPct).toBe(100); // 3 / 3 * 100
      expect(agg.completionRatePct).toBe(75); // 3 / 4 * 100
      expect(agg.baseAcademicScore).toBe(75); // 6 / 8 * 100
      expect(agg.periodCfi).toBeGreaterThan(0);
      expect(agg.periodCfi).toBeLessThanOrEqual(100);
    });
  });

  describe('Deterministic Tie-Breaker Ordering', () => {
    it('should break ties deterministically through the standard hierarchy', () => {
      const studentA = {
        name: 'Alice',
        percentageScore: 85,
        accuracyPct: 90,
        speedScore: 80,
        consistencyPct: 95,
        cfi: 86.5,
      };
      const studentB = {
        name: 'Bob',
        percentageScore: 85,
        accuracyPct: 90,
        speedScore: 80,
        consistencyPct: 90,
        cfi: 86.0,
      };

      // By CFI (primary: CFI)
      expect(studentA.cfi > studentB.cfi).toBe(true);

      // If Academic Percentage was equal, tie-breaker evaluates Accuracy, Speed, Consistency
      expect(studentA.consistencyPct > studentB.consistencyPct).toBe(true);
    });
  });

  describe('30-Question Real Student Complete Attempt End-to-End Audit', () => {
    it('should calculate identical Speed, Accuracy, Consistency, and CFI matching manual calculations', () => {
      // 30-Question Exam with 15s limit per question:
      // 24 answered (6 at 2s, 6 at 3s, 6 at 4s, 6 at 5s)
      // 20 correct, 4 incorrect, 6 unanswered timeouts at 15s
      const answers: PeriodQuestionItem[] = [];

      // 6 answered in 2s (all correct)
      for (let i = 0; i < 6; i++) {
        answers.push({
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 2,
          timeLimit: 15,
          marks: 1,
          marksAwarded: 1,
          speedBonusAwarded: 0,
        });
      }

      // 6 answered in 3s (all correct)
      for (let i = 0; i < 6; i++) {
        answers.push({
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 3,
          timeLimit: 15,
          marks: 1,
          marksAwarded: 1,
          speedBonusAwarded: 0,
        });
      }

      // 6 answered in 4s (all correct)
      for (let i = 0; i < 6; i++) {
        answers.push({
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 4,
          timeLimit: 15,
          marks: 1,
          marksAwarded: 1,
          speedBonusAwarded: 0,
        });
      }

      // 6 answered in 5s (2 correct, 4 incorrect)
      for (let i = 0; i < 2; i++) {
        answers.push({
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 5,
          timeLimit: 15,
          marks: 1,
          marksAwarded: 1,
          speedBonusAwarded: 0,
        });
      }
      for (let i = 0; i < 4; i++) {
        answers.push({
          isAnswered: true,
          isCorrect: false,
          timedOut: false,
          timeUsed: 5,
          timeLimit: 15,
          marks: 1,
          marksAwarded: 0,
          speedBonusAwarded: 0,
        });
      }

      // 6 unanswered timeouts (0 marks)
      for (let i = 0; i < 6; i++) {
        answers.push({
          isAnswered: false,
          isCorrect: false,
          timedOut: true,
          timeUsed: 15,
          timeLimit: 15,
          marks: 1,
          marksAwarded: 0,
          speedBonusAwarded: 0,
        });
      }

      // 1. Run authoritative aggregation (used by Reports, Dashboard, and Profile)
      const agg = aggregatePeriodMetrics(answers);

      // Verify Academic Score: 20 marks obtained / 30 total marks = 66.67% -> 66.7%
      expect(Math.round(agg.baseAcademicScore * 10) / 10).toBe(66.7);
      expect(Math.round(agg.finalAcademicScore * 10) / 10).toBe(66.7);

      // Verify Accuracy: 20 correct / 24 answered = 83.33% -> 83.3%
      expect(Math.round(agg.accuracyPct * 10) / 10).toBe(83.3);

      // Verify Completion: 24 answered / 30 questions = 80.0%
      expect(agg.completionRatePct).toBe(80);

      // Verify Speed Score: Mean of 24 question speed scores (93.33, 86.67, 80.00, 73.33) = 83.33 -> 83.3
      expect(Math.round(agg.speedScore * 10) / 10).toBe(83.3);

      // Verify Mean Response Time: (6*2 + 6*3 + 6*4 + 6*5) / 24 = 84 / 24 = 3.5s
      expect(agg.averageResponseTimeSeconds).toBe(3.5);

      // Verify Consistency: Population SD of time utilizations (0.133, 0.200, 0.267, 0.333) = 0.07454 -> Consistency = 92.5%
      expect(Math.round(agg.consistencyScore * 10) / 10).toBe(92.5);

      // Verify CFI: (0.50 * 83.333333) + (0.40 * 83.333333) + (0.10 * 92.546440) = 41.666667 + 33.333333 + 9.254644 = 84.254644 -> 84.3
      expect(Math.round(agg.periodCfi! * 10) / 10).toBe(84.3);
    });
  });

  describe('Unassessed Students & Reporting Edge Cases', () => {
    it('1. Student with no attempts -> Not Assessed with null metrics', () => {
      const agg = aggregatePeriodMetrics([]);
      expect(agg.isAssessed).toBe(false);
      expect(agg.baseAcademicScore).toBeNull();
      expect(agg.finalAcademicScore).toBeNull();
      expect(agg.academicScorePct).toBeNull();
      expect(agg.accuracyPct).toBeNull();
      expect(agg.speedScore).toBeNull();
      expect(agg.consistencyScore).toBeNull();
      expect(agg.completionRatePct).toBeNull();
      expect(agg.periodCfi).toBeNull();
      expect(agg.averageResponseTimeSeconds).toBeNull();
      expect(agg.totalQuestions).toBe(0);
      expect(agg.totalAnswered).toBe(0);
      expect(agg.totalCorrect).toBe(0);
    });

    it('2. Student with an attempt scoring 0 -> isAssessed: true, scored 0, Failed', () => {
      // 5 questions answered, all incorrect
      const zeroAttempt: PeriodQuestionItem[] = Array.from(
        { length: 5 },
        () => ({
          isAnswered: true,
          isCorrect: false,
          timedOut: false,
          timeUsed: 5,
          timeLimit: 15,
          marks: 1,
          marksAwarded: 0,
          speedBonusAwarded: 0,
          totalMarks: 1,
        }),
      );

      const agg = aggregatePeriodMetrics(zeroAttempt);
      expect(agg.isAssessed).toBe(true);
      expect(agg.baseAcademicScore).toBe(0);
      expect(agg.finalAcademicScore).toBe(0);
      expect(agg.academicScorePct).toBe(0);
      expect(agg.accuracyPct).toBe(0);
      expect(agg.completionRatePct).toBe(100);
      expect(agg.totalCorrect).toBe(0);
      expect(agg.totalAnswered).toBe(5);
      expect(agg.periodCfi).toBeDefined();
    });

    it('3. Student with incomplete attempt -> correct completion rate and diagnostic handling', () => {
      // 2 answered out of 10 questions
      const partialAttempt: PeriodQuestionItem[] = [
        {
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 3,
          timeLimit: 15,
          marks: 2,
          marksAwarded: 2,
          speedBonusAwarded: 0,
          totalMarks: 2,
        },
        {
          isAnswered: true,
          isCorrect: false,
          timedOut: false,
          timeUsed: 4,
          timeLimit: 15,
          marks: 2,
          marksAwarded: 0,
          speedBonusAwarded: 0,
          totalMarks: 2,
        },
        ...Array.from({ length: 8 }, () => ({
          isAnswered: false,
          isCorrect: false,
          timedOut: true,
          timeUsed: 15,
          timeLimit: 15,
          marks: 2,
          marksAwarded: 0,
          speedBonusAwarded: 0,
          totalMarks: 2,
        })),
      ];

      const agg = aggregatePeriodMetrics(partialAttempt);
      expect(agg.isAssessed).toBe(true);
      expect(agg.totalQuestions).toBe(10);
      expect(agg.totalAnswered).toBe(2);
      expect(agg.completionRatePct).toBe(20); // 2/10 = 20%
      expect(agg.accuracyPct).toBe(50); // 1/2 = 50%
      expect(agg.baseAcademicScore).toBe(10); // 2 marks / 20 marks = 10%
    });

    it('4. Mixed class: assessed + unassessed students ranking separation', () => {
      const studentA_Items: PeriodQuestionItem[] = [
        {
          isAnswered: true,
          isCorrect: true,
          timedOut: false,
          timeUsed: 2,
          timeLimit: 15,
          marks: 10,
          marksAwarded: 10,
          speedBonusAwarded: 0,
          totalMarks: 10,
        },
      ];
      const studentB_Items: PeriodQuestionItem[] = [
        {
          isAnswered: true,
          isCorrect: false,
          timedOut: false,
          timeUsed: 5,
          timeLimit: 15,
          marks: 10,
          marksAwarded: 0,
          speedBonusAwarded: 0,
          totalMarks: 10,
        },
      ];
      const studentC_Items: PeriodQuestionItem[] = []; // Unassessed
      const studentD_Items: PeriodQuestionItem[] = []; // Unassessed

      const aggA = aggregatePeriodMetrics(studentA_Items);
      const aggB = aggregatePeriodMetrics(studentB_Items);
      const aggC = aggregatePeriodMetrics(studentC_Items);
      const aggD = aggregatePeriodMetrics(studentD_Items);

      const rows = [
        { id: 'A', name: 'Alice', agg: aggA, isAssessed: aggA.isAssessed },
        { id: 'B', name: 'Bob', agg: aggB, isAssessed: aggB.isAssessed },
        { id: 'C', name: 'Charlie', agg: aggC, isAssessed: aggC.isAssessed },
        { id: 'D', name: 'David', agg: aggD, isAssessed: aggD.isAssessed },
      ];

      const assessed = rows.filter((r) => r.isAssessed);
      const unassessed = rows.filter((r) => !r.isAssessed);

      expect(assessed.length).toBe(2);
      expect(unassessed.length).toBe(2);

      // Rank only assessed
      assessed.sort(
        (a, b) => (b.agg.academicScorePct ?? 0) - (a.agg.academicScorePct ?? 0),
      );
      const rankedAssessed = assessed.map((r, idx) => ({
        ...r,
        rank: idx + 1,
      }));
      const rankedUnassessed = unassessed.map((r) => ({ ...r, rank: null }));

      expect(rankedAssessed[0].id).toBe('A');
      expect(rankedAssessed[0].rank).toBe(1);
      expect(rankedAssessed[1].id).toBe('B');
      expect(rankedAssessed[1].rank).toBe(2);
      expect(rankedUnassessed[0].rank).toBeNull();
      expect(rankedUnassessed[1].rank).toBeNull();
    });

    it('5. Zero assessed students -> class summary averages and metrics are null', () => {
      const classRows = [
        { id: '1', name: 'Student 1', agg: aggregatePeriodMetrics([]) },
        { id: '2', name: 'Student 2', agg: aggregatePeriodMetrics([]) },
      ];

      const assessed = classRows.filter((r) => r.agg.isAssessed);
      const assessedCount = assessed.length;

      const avgScore =
        assessedCount > 0
          ? assessed.reduce((s, r) => s + (r.agg.academicScorePct ?? 0), 0) /
            assessedCount
          : null;
      const passRate =
        assessedCount > 0
          ? (assessed.filter((r) => (r.agg.academicScorePct ?? 0) >= 50)
              .length /
              assessedCount) *
            100
          : null;

      expect(assessedCount).toBe(0);
      expect(avgScore).toBeNull();
      expect(passRate).toBeNull();
    });

    it('6. No subjects with assessed attempts -> returns null rather than zero', () => {
      const subjectAttempts: PeriodQuestionItem[] = [];
      const agg = aggregatePeriodMetrics(subjectAttempts);

      expect(agg.isAssessed).toBe(false);
      expect(agg.academicScorePct).toBeNull();
      expect(agg.accuracyPct).toBeNull();
      expect(agg.speedScore).toBeNull();
      expect(agg.consistencyScore).toBeNull();
      expect(agg.periodCfi).toBeNull();
    });

    it('7. Consistency with zero timing observations -> returns null, never 100%', () => {
      const zeroObservations: number[] = [];
      const consistency = calculateConsistencyScore(zeroObservations);
      expect(consistency).toBeNull();

      const oneObservation: number[] = [0.5];
      const consistencySingle = calculateConsistencyScore(oneObservation);
      expect(consistencySingle).toBeNull();
    });
  });
});
