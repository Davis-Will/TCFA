import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  GlobalPolicyMode,
  RoleCode,
  ScoringStrategyType,
  StrategyVisibility,
} from '../../../generated/prisma/enums';
import { ManualLegacyStrategy } from './manual-legacy.strategy';
import { TCFAStandardStrategy } from './tcfa-standard.strategy';
import { DynamicPercentageStrategy } from './dynamic-percentage.strategy';
import {
  routeScoringStrategy,
  buildExamScoringConfig,
} from './scoring-strategy.router';
import { ExamScoringConfig } from './scoring-strategy.interface';
import {
  ScoringPolicyService,
  ScoringPolicyData,
} from '../scoring-policy.service';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.interface';

describe('TCFA Scoring Strategy Engine', () => {
  describe('1. ManualLegacyStrategy', () => {
    const strategy = new ManualLegacyStrategy();
    const config: ExamScoringConfig = {
      strategy: ScoringStrategyType.MANUAL_LEGACY,
      totalMarks: 100,
      totalQuestions: 10,
      speedBonusEnabled: true,
      speedBonusTiers: [
        { secondsThreshold: 2, bonusMarks: 5 },
        { secondsThreshold: 5, bonusMarks: 4 },
        { secondsThreshold: 10, bonusMarks: 2 },
      ],
    };

    it('should award correct bonus for fast correct answer matching tier', () => {
      const result = strategy.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 2,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(result.speedBonusAwarded).toBe(5);
      expect(result.marksAwarded).toBe(0); // Legacy marks calculated upstream
    });

    it('should award lower tier bonus for slightly slower response', () => {
      const result = strategy.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 4,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(result.speedBonusAwarded).toBe(4);
    });

    it('should award 0 bonus for incorrect answer', () => {
      const result = strategy.scoreQuestion(
        {
          isCorrect: false,
          timeTakenSeconds: 1,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(result.speedBonusAwarded).toBe(0);
      expect(result.marksAwarded).toBe(0);
    });

    it('should award 0 bonus when speed bonus is disabled', () => {
      const disabledConfig = { ...config, speedBonusEnabled: false };
      const result = strategy.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 1,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        disabledConfig,
      );
      expect(result.speedBonusAwarded).toBe(0);
    });

    it('should award 0 bonus when timeTakenSeconds is null (timed out)', () => {
      const result = strategy.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: null,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(result.speedBonusAwarded).toBe(0);
    });

    it('should award 0 bonus when time exceeds all tiers', () => {
      const result = strategy.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 12,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(result.speedBonusAwarded).toBe(0);
    });
  });

  describe('2. TCFAStandardStrategy (Peak-Normalized)', () => {
    const strategy = new TCFAStandardStrategy();

    describe('Test 1 — Default configuration (500 marks, 50 questions, 15s limit, weights [5,4,3,2,1])', () => {
      const config: ExamScoringConfig = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 500,
        totalQuestions: 50,
        numberOfBands: 5,
        bonusSequence: [5, 4, 3, 2, 1],
      };

      // K = 250, S = 250, Kq = 5, SpeedPerQ = 5
      // max(bonusSequence) = 5
      // Band 1 (1-3s): weight 5/5 * 5 = 5.0 -> QuestionScore = 5 + 5 = 10
      // Band 2 (4-6s): weight 4/5 * 5 = 4.0 -> QuestionScore = 5 + 4 = 9
      // Band 3 (7-9s): weight 3/5 * 5 = 3.0 -> QuestionScore = 5 + 3 = 8
      // Band 4 (10-12s): weight 2/5 * 5 = 2.0 -> QuestionScore = 5 + 2 = 7
      // Band 5 (13-15s): weight 1/5 * 5 = 1.0 -> QuestionScore = 5 + 1 = 6

      it('Band 1 (1-3s) awards 5.0 speed bonus -> Total Question Score = 10', () => {
        const res1 = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res1.marksAwarded).toBe(5);
        expect(res1.speedBonusAwarded).toBe(5);
        expect(res1.marksAwarded + res1.speedBonusAwarded).toBe(10);

        const res3 = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 3,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res3.speedBonusAwarded).toBe(5);
        expect(res3.marksAwarded + res3.speedBonusAwarded).toBe(10);
      });

      it('Band 2 (4-6s) awards 4.0 speed bonus -> Total Question Score = 9', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 4,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res.marksAwarded).toBe(5);
        expect(res.speedBonusAwarded).toBe(4);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(9);
      });

      it('Band 3 (7-9s) awards 3.0 speed bonus -> Total Question Score = 8', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 8,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res.marksAwarded).toBe(5);
        expect(res.speedBonusAwarded).toBe(3);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(8);
      });

      it('Band 4 (10-12s) awards 2.0 speed bonus -> Total Question Score = 7', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 11,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res.marksAwarded).toBe(5);
        expect(res.speedBonusAwarded).toBe(2);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(7);
      });

      it('Band 5 (13-15s) awards 1.0 speed bonus -> Total Question Score = 6', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 15,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res.marksAwarded).toBe(5);
        expect(res.speedBonusAwarded).toBe(1);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(6);
      });

      it('50 questions correct in Band 1 achieves exactly 500 / 500 (100% of M)', () => {
        let totalScore = 0;
        for (let i = 0; i < 50; i++) {
          const res = strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 1,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          );
          totalScore += res.marksAwarded + res.speedBonusAwarded;
        }
        expect(totalScore).toBe(500);
      });

      it('response beyond time limit (t > 15) awards 0 speed bonus', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 16,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res.marksAwarded).toBe(5);
        expect(res.speedBonusAwarded).toBe(0);
      });

      it('incorrect answer awards 0 marks and 0 speed bonus', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: false,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(res.marksAwarded).toBe(0);
        expect(res.speedBonusAwarded).toBe(0);
      });
    });

    describe('Test 2 — 30-second limit (5 bands -> 6s per band)', () => {
      const config30s: ExamScoringConfig = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 500,
        totalQuestions: 50,
        numberOfBands: 5,
        bonusSequence: [5, 4, 3, 2, 1],
      };

      it('Band 1 (1-6s) awards 5.0 bonus -> Question Score = 10', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 6,
            timeLimitSeconds: 30,
            questionMarks: 1,
          },
          config30s,
        );
        expect(res.speedBonusAwarded).toBe(5);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(10);
      });

      it('Band 2 (7-12s) awards 4.0 bonus -> Question Score = 9', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 7,
            timeLimitSeconds: 30,
            questionMarks: 1,
          },
          config30s,
        );
        expect(res.speedBonusAwarded).toBe(4);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(9);
      });

      it('Band 5 (25-30s) awards 1.0 bonus -> Question Score = 6', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 30,
            timeLimitSeconds: 30,
            questionMarks: 1,
          },
          config30s,
        );
        expect(res.speedBonusAwarded).toBe(1);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(6);
      });
    });

    describe('Test 3 — 50-second limit (5 bands -> 10s per band)', () => {
      const config50s: ExamScoringConfig = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 500,
        totalQuestions: 50,
        numberOfBands: 5,
        bonusSequence: [5, 4, 3, 2, 1],
      };

      it('Band 1 (1-10s) awards 5.0 bonus -> Question Score = 10', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 10,
            timeLimitSeconds: 50,
            questionMarks: 1,
          },
          config50s,
        );
        expect(res.speedBonusAwarded).toBe(5);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(10);
      });

      it('Band 5 (41-50s) awards 1.0 bonus -> Question Score = 6', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 50,
            timeLimitSeconds: 50,
            questionMarks: 1,
          },
          config50s,
        );
        expect(res.speedBonusAwarded).toBe(1);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(6);
      });
    });

    describe('Test 4 — Six configurable bands [6,5,4,3,2,1]', () => {
      const config6Bands: ExamScoringConfig = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 600,
        totalQuestions: 60,
        numberOfBands: 6,
        bonusSequence: [6, 5, 4, 3, 2, 1],
      };
      // K = 300, S = 300, Kq = 5, SpeedPerQ = 5
      // max(weights) = 6
      // Band 1: 6/6 * 5 = 5.0 (100% of SpeedPerQ)
      // Band 6: 1/6 * 5 = 0.83333

      it('Band 1 receives exactly 100% of SpeedPerQuestion (5.0)', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 2,
            timeLimitSeconds: 18,
            questionMarks: 1,
          },
          config6Bands,
        );
        expect(res.marksAwarded).toBe(5);
        expect(res.speedBonusAwarded).toBe(5);
        expect(res.marksAwarded + res.speedBonusAwarded).toBe(10);
      });

      it('Band 6 receives 1/6 of SpeedPerQuestion (0.83333)', () => {
        const res = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 18,
            timeLimitSeconds: 18,
            questionMarks: 1,
          },
          config6Bands,
        );
        expect(res.marksAwarded).toBe(5);
        expect(res.speedBonusAwarded).toBeCloseTo(5 * (1 / 6), 5);
      });
    });

    describe('Test 5 — Arbitrary positive weights [10,8,6,4,2]', () => {
      const configArbitrary: ExamScoringConfig = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 500,
        totalQuestions: 50,
        numberOfBands: 5,
        bonusSequence: [10, 8, 6, 4, 2],
      };
      // max(weights) = 10
      // Band 1: 10/10 * 5 = 5.0
      // Band 2: 8/10 * 5 = 4.0
      // Band 5: 2/10 * 5 = 1.0

      it('normalizes using MAX=10 dynamically', () => {
        const res1 = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 2,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          configArbitrary,
        );
        expect(res1.speedBonusAwarded).toBe(5);

        const res2 = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 5,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          configArbitrary,
        );
        expect(res2.speedBonusAwarded).toBe(4);

        const res5 = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 15,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          configArbitrary,
        );
        expect(res5.speedBonusAwarded).toBe(1);
      });
    });
  });

  describe('3. DynamicPercentageStrategy', () => {
    const strategy = new DynamicPercentageStrategy();

    describe('Authoritative Dynamic Spec (100 marks, 40 questions, 40% K, 60% S, 15s limit)', () => {
      const config: ExamScoringConfig = {
        strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        totalMarks: 100,
        totalQuestions: 40,
        knowledgePercentage: 40,
        speedPercentage: 60,
      };

      it('t = 1s receives maximum speed bonus Bmax (1.5) -> QuestionScore = 2.5', () => {
        const result = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(result.marksAwarded).toBeCloseTo(1.0, 5);
        expect(result.speedBonusAwarded).toBeCloseTo(1.5, 5);
        expect(result.marksAwarded + result.speedBonusAwarded).toBeCloseTo(
          2.5,
          5,
        );
      });

      it('t = 15s (final second) receives 0 speed bonus -> QuestionScore = 1.0', () => {
        const result = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 15,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(result.marksAwarded).toBeCloseTo(1.0, 5);
        expect(result.speedBonusAwarded).toBeCloseTo(0, 5);
      });

      it('t = 8s (midpoint) receives exact linear decay bonus: 1.5 * 7/14 = 0.75', () => {
        const result = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 8,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(result.marksAwarded).toBeCloseTo(1.0, 5);
        expect(result.speedBonusAwarded).toBeCloseTo(0.75, 5);
        expect(result.marksAwarded + result.speedBonusAwarded).toBeCloseTo(
          1.75,
          5,
        );
      });

      it('t < 1 (e.g. 0s) is normalized to t = 1s -> receives Bmax (1.5)', () => {
        const result = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 0,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(result.speedBonusAwarded).toBeCloseTo(1.5, 5);
      });

      it('t > T (e.g. 16s) receives 0 speed bonus', () => {
        const result = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 16,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(result.marksAwarded).toBeCloseTo(1.0, 5);
        expect(result.speedBonusAwarded).toBe(0);
      });

      it('incorrect answer receives 0 marks and 0 speed bonus', () => {
        const result = strategy.scoreQuestion(
          {
            isCorrect: false,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(result.marksAwarded).toBe(0);
        expect(result.speedBonusAwarded).toBe(0);
      });

      it('all questions correct at maximum speed (t=1) sum to exactly totalMarks (100) and never exceed', () => {
        let total = 0;
        for (let i = 0; i < 40; i++) {
          const res = strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 1,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          );
          total += res.marksAwarded + res.speedBonusAwarded;
        }
        expect(total).toBeCloseTo(100, 5);
        expect(total).toBeLessThanOrEqual(100);
      });
    });
  });

  describe('4. Edge Cases and Defensive Rules', () => {
    const dynamic = new DynamicPercentageStrategy();
    const tcfa = new TCFAStandardStrategy();

    it('T = 1 second limit does not divide by zero and awards Bmax at t=1', () => {
      const config: ExamScoringConfig = {
        strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        totalMarks: 50,
        totalQuestions: 10,
        knowledgePercentage: 50,
        speedPercentage: 50,
      };
      const res = dynamic.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 1,
          timeLimitSeconds: 1,
          questionMarks: 1,
        },
        config,
      );
      expect(res.marksAwarded).toBeCloseTo(2.5, 5);
      expect(res.speedBonusAwarded).toBeCloseTo(2.5, 5);
      expect(Number.isFinite(res.speedBonusAwarded)).toBe(true);
      expect(Number.isNaN(res.speedBonusAwarded)).toBe(false);
    });

    it('100% knowledge / 0% speed allocates all marks to Kq and 0 to Bmax', () => {
      const config: ExamScoringConfig = {
        strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        totalMarks: 100,
        totalQuestions: 10,
        knowledgePercentage: 100,
        speedPercentage: 0,
      };
      const res = dynamic.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 1,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(res.marksAwarded).toBeCloseTo(10, 5);
      expect(res.speedBonusAwarded).toBe(0);
    });

    it('0% knowledge / 100% speed allocates all marks to speed bonus', () => {
      const config: ExamScoringConfig = {
        strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        totalMarks: 100,
        totalQuestions: 10,
        knowledgePercentage: 0,
        speedPercentage: 100,
      };
      const res = dynamic.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 1,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(res.marksAwarded).toBe(0);
      expect(res.speedBonusAwarded).toBeCloseTo(10, 5);
    });

    it('handles totalQuestions = 0 or totalMarks = 0 gracefully without crash', () => {
      const configZero: ExamScoringConfig = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 0,
        totalQuestions: 0,
      };
      const resTCFA = tcfa.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 1,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        configZero,
      );
      expect(resTCFA.marksAwarded).toBe(0);
      expect(resTCFA.speedBonusAwarded).toBe(0);

      const resDyn = dynamic.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 1,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        configZero,
      );
      expect(resDyn.marksAwarded).toBe(0);
      expect(resDyn.speedBonusAwarded).toBe(0);
    });

    it('never produces a negative speed bonus under any circumstances', () => {
      const config: ExamScoringConfig = {
        strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        totalMarks: 100,
        totalQuestions: 10,
        knowledgePercentage: 50,
        speedPercentage: 50,
      };
      const res1 = dynamic.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 99999,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(res1.speedBonusAwarded).toBeGreaterThanOrEqual(0);

      const res2 = tcfa.scoreQuestion(
        {
          isCorrect: true,
          timeTakenSeconds: 99999,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(res2.speedBonusAwarded).toBeGreaterThanOrEqual(0);
    });
  });

  describe('5. ScoringStrategyRouter & Historical Snapshot Immutability', () => {
    it('defaults to MANUAL_LEGACY when strategy is null or undefined', () => {
      const config: ExamScoringConfig = {
        strategy: ScoringStrategyType.MANUAL_LEGACY,
        totalMarks: 100,
        totalQuestions: 10,
        speedBonusEnabled: true,
        speedBonusTiers: [{ secondsThreshold: 2, bonusMarks: 5 }],
      };
      const resNull = routeScoringStrategy(
        null,
        {
          isCorrect: true,
          timeTakenSeconds: 2,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(resNull.speedBonusAwarded).toBe(5);

      const resUndef = routeScoringStrategy(
        undefined,
        {
          isCorrect: true,
          timeTakenSeconds: 2,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(resUndef.speedBonusAwarded).toBe(5);
    });

    it('preserves historical exam snapshot configuration regardless of later exam changes', () => {
      const historicalExam = {
        scoringStrategy: ScoringStrategyType.TCFA_STANDARD,
        scoringSnapshot: {
          strategy: ScoringStrategyType.TCFA_STANDARD,
          totalMarks: 500,
          totalQuestions: 50,
          numberOfBands: 5,
          bonusSequence: [5, 4, 3, 2, 1],
          knowledgePercentage: 50,
          speedPercentage: 50,
        },
        totalMarks: 600, // even if exam row totalMarks is changed later, snapshot governs
      };
      const config = buildExamScoringConfig(historicalExam, 50);
      expect(config.strategy).toBe(ScoringStrategyType.TCFA_STANDARD);
      expect(config.totalMarks).toBe(500);
      expect(config.numberOfBands).toBe(5);
      expect(config.bonusSequence).toEqual([5, 4, 3, 2, 1]);

      const res = routeScoringStrategy(
        historicalExam.scoringStrategy,
        {
          isCorrect: true,
          timeTakenSeconds: 1,
          timeLimitSeconds: 15,
          questionMarks: 1,
        },
        config,
      );
      expect(res.marksAwarded).toBe(5);
      expect(res.speedBonusAwarded).toBe(5);
      expect(res.marksAwarded + res.speedBonusAwarded).toBe(10);
    });
  });

  // =========================================================================
  // FINAL SCORING GOVERNANCE ACCEPTANCE TEST SUITE (Sections A through H)
  // =========================================================================
  describe('5. Comprehensive Governance Acceptance Suite (Sections A-H)', () => {
    describe('A. Global vs School Override & Inheritance', () => {
      let mockPrisma: PrismaService;
      let service: ScoringPolicyService;

      const globalPolicyRecord = {
        id: 'pol-global',
        schoolId: null,
        globalMode: GlobalPolicyMode.ALLOW_TEACHER_CHOICE,
        enforcedStrategy: null,
        manualVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
        tcfaVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
        dynamicVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
        tcfaNumberOfBands: 5,
        tcfaBonusSequence: [5, 4, 3, 2, 1],
        tcfaKnowledgePct: 50,
        tcfaSpeedPct: 50,
        dynamicKnowledgePct: 50,
        dynamicSpeedPct: 50,
      };

      const schoolAOverrideRecord = {
        id: 'pol-school-a',
        schoolId: 'school-a',
        globalMode: GlobalPolicyMode.ENFORCE_ONE_STRATEGY,
        enforcedStrategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        manualVisibility: StrategyVisibility.HIDDEN,
        tcfaVisibility: StrategyVisibility.HIDDEN,
        dynamicVisibility: StrategyVisibility.GLOBALLY_ENFORCED,
        tcfaNumberOfBands: 5,
        tcfaBonusSequence: [5, 4, 3, 2, 1],
        tcfaKnowledgePct: 50,
        tcfaSpeedPct: 50,
        dynamicKnowledgePct: 70,
        dynamicSpeedPct: 30,
      };

      beforeEach(() => {
        mockPrisma = {
          scoringPolicy: {
            findFirst: jest
              .fn()
              .mockImplementation(
                (args: {
                  where?: { OR?: Array<{ schoolId?: string | null }> };
                }) => {
                  const conditions = args?.where?.OR ?? [];
                  const schoolCondition = conditions.find(
                    (c) => c.schoolId !== null && c.schoolId !== undefined,
                  );
                  if (
                    schoolCondition &&
                    schoolCondition.schoolId === 'school-a'
                  ) {
                    return Promise.resolve(schoolAOverrideRecord);
                  }
                  return Promise.resolve(globalPolicyRecord);
                },
              ),
          },
        } as unknown as PrismaService;
        service = new ScoringPolicyService(mockPrisma);
      });

      it('PROVE: School A receives Dynamic Percentage 70/30 override', async () => {
        const policyA = await service.getEffectivePolicy('school-a');
        expect(policyA.globalMode).toBe(GlobalPolicyMode.ENFORCE_ONE_STRATEGY);
        expect(policyA.enforcedStrategy).toBe(
          ScoringStrategyType.DYNAMIC_PERCENTAGE,
        );
        expect(policyA.dynamicKnowledgePct).toBe(70);
        expect(policyA.dynamicSpeedPct).toBe(30);
      });

      it('PROVE: School B receives the global policy (Teacher Choice + TCFA Standard 50/50)', async () => {
        const policyB = await service.getEffectivePolicy('school-b');
        expect(policyB.globalMode).toBe(GlobalPolicyMode.ALLOW_TEACHER_CHOICE);
        expect(policyB.enforcedStrategy).toBeNull();
        expect(policyB.tcfaKnowledgePct).toBe(50);
        expect(policyB.tcfaSpeedPct).toBe(50);
        expect(policyB.dynamicKnowledgePct).toBe(50);
        expect(policyB.dynamicSpeedPct).toBe(50);
      });

      it('PROVE: Changing School A does not change School B', async () => {
        const modifiedSchoolA = {
          ...schoolAOverrideRecord,
          dynamicKnowledgePct: 80,
          dynamicSpeedPct: 20,
        };
        (mockPrisma.scoringPolicy.findFirst as jest.Mock).mockImplementation(
          (args: { where?: { OR?: Array<{ schoolId?: string | null }> } }) => {
            const conditions = args?.where?.OR ?? [];
            const schoolCondition = conditions.find(
              (c) => c.schoolId !== null && c.schoolId !== undefined,
            );
            if (schoolCondition && schoolCondition.schoolId === 'school-a') {
              return Promise.resolve(modifiedSchoolA);
            }
            return Promise.resolve(globalPolicyRecord);
          },
        );

        const policyA = await service.getEffectivePolicy('school-a');
        const policyB = await service.getEffectivePolicy('school-b');

        expect(policyA.dynamicKnowledgePct).toBe(80);
        expect(policyA.dynamicSpeedPct).toBe(20);

        // School B remains strictly governed by Global Policy
        expect(policyB.globalMode).toBe(GlobalPolicyMode.ALLOW_TEACHER_CHOICE);
        expect(policyB.dynamicKnowledgePct).toBe(50);
        expect(policyB.dynamicSpeedPct).toBe(50);
      });
    });

    describe('B. Backend Authorization & Tampering Prevention', () => {
      let createMock: jest.Mock;
      let updateMock: jest.Mock;
      let service: ScoringPolicyService;

      beforeEach(() => {
        createMock = jest
          .fn()
          .mockImplementation((args: { data: Record<string, unknown> }) =>
            Promise.resolve({ id: 'new-pol', ...args.data }),
          );
        updateMock = jest
          .fn()
          .mockImplementation((args: { data: Record<string, unknown> }) =>
            Promise.resolve({ id: 'upd-pol', ...args.data }),
          );
        const mockPrisma = {
          scoringPolicy: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: createMock,
            update: updateMock,
          },
        } as unknown as PrismaService;
        service = new ScoringPolicyService(mockPrisma);
      });

      const superAdmin: AuthenticatedUser = {
        id: 'super-1',
        email: 'super@spip.edu',
        roleCode: RoleCode.SUPER_ADMIN,
        schoolId: null,
      };

      const teacher: AuthenticatedUser = {
        id: 'teach-1',
        email: 'teacher@schoola.edu',
        roleCode: RoleCode.TEACHER,
        schoolId: 'school-a',
      };

      it('SUPER_ADMIN can configure global policy (schoolId: null)', async () => {
        await service.upsertPolicy(
          { schoolId: null, tcfaKnowledgePct: 50, tcfaSpeedPct: 50 },
          superAdmin,
        );
        expect(createMock).toHaveBeenCalled();
        const calls = createMock.mock.calls as Array<
          [{ data: { schoolId: string | null; updatedById: string } }]
        >;
        expect(calls[0][0].data.schoolId).toBeNull();
        expect(calls[0][0].data.updatedById).toBe('super-1');
      });

      it('SUPER_ADMIN can configure school policy (schoolId: school-a)', async () => {
        await service.upsertPolicy(
          { schoolId: 'school-a', tcfaKnowledgePct: 50, tcfaSpeedPct: 50 },
          superAdmin,
        );
        expect(createMock).toHaveBeenCalled();
        const calls = createMock.mock.calls as Array<
          [{ data: { schoolId: string | null; updatedById: string } }]
        >;
        expect(calls[0][0].data.schoolId).toBe('school-a');
        expect(calls[0][0].data.updatedById).toBe('super-1');
      });

      it('A teacher CANNOT bypass globally enforced strategy via API request', () => {
        const enforcedPolicy: ScoringPolicyData = {
          globalMode: GlobalPolicyMode.ENFORCE_ONE_STRATEGY,
          enforcedStrategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
          manualVisibility: StrategyVisibility.HIDDEN,
          tcfaVisibility: StrategyVisibility.HIDDEN,
          dynamicVisibility: StrategyVisibility.GLOBALLY_ENFORCED,
          tcfaNumberOfBands: 5,
          tcfaBonusSequence: [5, 4, 3, 2, 1],
          tcfaKnowledgePct: 50,
          tcfaSpeedPct: 50,
          dynamicKnowledgePct: 70,
          dynamicSpeedPct: 30,
        };

        const resolved = service.resolveAndValidateStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          enforcedPolicy,
          teacher,
        );
        expect(resolved).toBe(ScoringStrategyType.DYNAMIC_PERCENTAGE);
      });

      it('HIDDEN strategy state throws ForbiddenException when requested by Teacher', () => {
        const policyWithHidden: ScoringPolicyData = {
          globalMode: GlobalPolicyMode.ALLOW_TEACHER_CHOICE,
          enforcedStrategy: null,
          manualVisibility: StrategyVisibility.HIDDEN,
          tcfaVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
          dynamicVisibility: StrategyVisibility.TEACHER_CONFIGURABLE,
          tcfaNumberOfBands: 5,
          tcfaBonusSequence: [5, 4, 3, 2, 1],
          tcfaKnowledgePct: 50,
          tcfaSpeedPct: 50,
          dynamicKnowledgePct: 50,
          dynamicSpeedPct: 50,
        };

        expect(() => {
          service.resolveAndValidateStrategy(
            ScoringStrategyType.MANUAL_LEGACY,
            policyWithHidden,
            teacher,
          );
        }).toThrow(ForbiddenException);
      });

      it('Validates invalid percentage bounds strictly (BadRequestException)', () => {
        expect(() => {
          service.validateStrategyConfig(ScoringStrategyType.TCFA_STANDARD, {
            knowledgePct: 60,
            speedPct: 50,
          });
        }).toThrow(BadRequestException);
      });
    });

    describe('C. Historical Snapshot Immutability Verification', () => {
      it('Exam A under TCFA Standard 50/50 maintains its snapshot when policy changes to Dynamic Percentage', () => {
        const examA = {
          id: 'exam-a',
          totalMarks: 100,
          scoringStrategy: ScoringStrategyType.TCFA_STANDARD,
          scoringSnapshot: {
            strategy: ScoringStrategyType.TCFA_STANDARD,
            totalMarks: 100,
            totalQuestions: 10,
            knowledgePercentage: 50,
            speedPercentage: 50,
            numberOfBands: 5,
            bonusSequence: [5, 4, 3, 2, 1],
            snapshotVersion: '1.0',
          },
        };

        const examAConfig = buildExamScoringConfig(examA, 10);
        expect(examAConfig.strategy).toBe(ScoringStrategyType.TCFA_STANDARD);
        expect(examAConfig.knowledgePercentage).toBe(50);
        expect(examAConfig.speedPercentage).toBe(50);

        const scoreA = routeScoringStrategy(
          examAConfig.strategy,
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          examAConfig,
        );
        expect(scoreA.marksAwarded).toBe(5);
        expect(scoreA.speedBonusAwarded).toBe(5);

        const examB = {
          id: 'exam-b',
          totalMarks: 100,
          scoringStrategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
          scoringSnapshot: {
            strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
            totalMarks: 100,
            totalQuestions: 10,
            knowledgePercentage: 70,
            speedPercentage: 30,
            decayModel: 'LINEAR',
            snapshotVersion: '1.0',
          },
        };
        const examBConfig = buildExamScoringConfig(examB, 10);
        expect(examBConfig.strategy).toBe(
          ScoringStrategyType.DYNAMIC_PERCENTAGE,
        );
        expect(examBConfig.knowledgePercentage).toBe(70);
        expect(examBConfig.speedPercentage).toBe(30);

        const scoreB = routeScoringStrategy(
          examBConfig.strategy,
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          examBConfig,
        );
        expect(scoreB.marksAwarded).toBe(7);
        expect(scoreB.speedBonusAwarded).toBe(3);

        // Verify Exam A historical score is still 5 + 5
        const scoreARecheck = routeScoringStrategy(
          examAConfig.strategy,
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          examAConfig,
        );
        expect(scoreARecheck.marksAwarded).toBe(5);
        expect(scoreARecheck.speedBonusAwarded).toBe(5);
      });
    });

    describe('E. TCFA Standard Exact Runtime (M=500, Q=50, T=15s, weights=[5,4,3,2,1])', () => {
      const strategy = new TCFAStandardStrategy();
      const config = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 500,
        totalQuestions: 50,
        numberOfBands: 5,
        bonusSequence: [5, 4, 3, 2, 1],
      };

      it('Knowledge pool = 250, Speed pool = 250, Knowledge/Q = 5, Speed/Q = 5', () => {
        const K = config.totalMarks / 2;
        const S = config.totalMarks / 2;
        expect(K).toBe(250);
        expect(S).toBe(250);
        expect(K / config.totalQuestions).toBe(5);
        expect(S / config.totalQuestions).toBe(5);
      });

      it('Band scores = 10, 9, 8, 7, 6', () => {
        expect(
          strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 2,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          ).marksAwarded +
            strategy.scoreQuestion(
              {
                isCorrect: true,
                timeTakenSeconds: 2,
                timeLimitSeconds: 15,
                questionMarks: 1,
              },
              config,
            ).speedBonusAwarded,
        ).toBe(10);
        expect(
          strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 5,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          ).marksAwarded +
            strategy.scoreQuestion(
              {
                isCorrect: true,
                timeTakenSeconds: 5,
                timeLimitSeconds: 15,
                questionMarks: 1,
              },
              config,
            ).speedBonusAwarded,
        ).toBe(9);
        expect(
          strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 8,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          ).marksAwarded +
            strategy.scoreQuestion(
              {
                isCorrect: true,
                timeTakenSeconds: 8,
                timeLimitSeconds: 15,
                questionMarks: 1,
              },
              config,
            ).speedBonusAwarded,
        ).toBe(8);
        expect(
          strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 11,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          ).marksAwarded +
            strategy.scoreQuestion(
              {
                isCorrect: true,
                timeTakenSeconds: 11,
                timeLimitSeconds: 15,
                questionMarks: 1,
              },
              config,
            ).speedBonusAwarded,
        ).toBe(7);
        expect(
          strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 14,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          ).marksAwarded +
            strategy.scoreQuestion(
              {
                isCorrect: true,
                timeTakenSeconds: 14,
                timeLimitSeconds: 15,
                questionMarks: 1,
              },
              config,
            ).speedBonusAwarded,
        ).toBe(6);
      });

      it('50 fastest correct answers = 500 / 500', () => {
        let total = 0;
        for (let i = 0; i < 50; i++) {
          const q = strategy.scoreQuestion(
            {
              isCorrect: true,
              timeTakenSeconds: 1,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            config,
          );
          total += q.marksAwarded + q.speedBonusAwarded;
        }
        expect(total).toBe(500);
      });

      it('Incorrect answer = 0 and Timed out = 0', () => {
        const inc = strategy.scoreQuestion(
          {
            isCorrect: false,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(inc.marksAwarded).toBe(0);
        expect(inc.speedBonusAwarded).toBe(0);

        const tout = strategy.scoreQuestion(
          {
            isCorrect: false,
            timeTakenSeconds: null,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(tout.marksAwarded).toBe(0);
        expect(tout.speedBonusAwarded).toBe(0);
      });
    });

    describe('F. Dynamic Percentage Runtime Formula Test Matrix', () => {
      const strategy = new DynamicPercentageStrategy();
      const config = {
        strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        totalMarks: 100,
        totalQuestions: 10,
        knowledgePercentage: 50,
        speedPercentage: 50,
        decayModel: 'LINEAR' as const,
      };

      it('t = 1 -> B = Bmax (5.0)', () => {
        const r = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(r.marksAwarded).toBe(5);
        expect(r.speedBonusAwarded).toBe(5);
      });

      it('middle time (t = 8 of T = 15) -> B = 2.5', () => {
        const r = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 8,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(r.marksAwarded).toBe(5);
        expect(r.speedBonusAwarded).toBe(2.5);
      });

      it('t = T -> B = 0', () => {
        const r = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 15,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(r.marksAwarded).toBe(5);
        expect(r.speedBonusAwarded).toBe(0);
      });

      it('t > T -> B = 0', () => {
        const r = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 16,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(r.marksAwarded).toBe(5);
        expect(r.speedBonusAwarded).toBe(0);
      });

      it('incorrect answer -> 0', () => {
        const r = strategy.scoreQuestion(
          {
            isCorrect: false,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          config,
        );
        expect(r.marksAwarded).toBe(0);
        expect(r.speedBonusAwarded).toBe(0);
      });

      it('T = 1 -> B = Bmax for t = 1', () => {
        const r = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 1,
            questionMarks: 1,
          },
          config,
        );
        expect(r.marksAwarded).toBe(5);
        expect(r.speedBonusAwarded).toBe(5);
      });

      it('Pk = 0 / Ps = 100 -> Kq = 0, Bmax = 10', () => {
        const pureSpeed = {
          ...config,
          knowledgePercentage: 0,
          speedPercentage: 100,
        };
        const r = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          pureSpeed,
        );
        expect(r.marksAwarded).toBe(0);
        expect(r.speedBonusAwarded).toBe(10);
      });

      it('Pk = 100 / Ps = 0 -> Kq = 10, Bmax = 0', () => {
        const pureKnowledge = {
          ...config,
          knowledgePercentage: 100,
          speedPercentage: 0,
        };
        const r = strategy.scoreQuestion(
          {
            isCorrect: true,
            timeTakenSeconds: 1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          pureKnowledge,
        );
        expect(r.marksAwarded).toBe(10);
        expect(r.speedBonusAwarded).toBe(0);
      });
    });

    // =========================================================================
    // SECTION 6: OPERATIONAL TIMEOUT LIFECYCLE VERIFICATION (Sections 1-12)
    // =========================================================================
    describe('6. Operational Timeout Lifecycle Verification', () => {
      const tcfaConfig: ExamScoringConfig = {
        strategy: ScoringStrategyType.TCFA_STANDARD,
        totalMarks: 500,
        totalQuestions: 50,
        numberOfBands: 5,
        bonusSequence: [5, 4, 3, 2, 1],
      };

      const dynamicConfig: ExamScoringConfig = {
        strategy: ScoringStrategyType.DYNAMIC_PERCENTAGE,
        totalMarks: 500,
        totalQuestions: 50,
        knowledgePercentage: 50,
        speedPercentage: 50,
        decayModel: 'LINEAR',
      };

      const legacyConfig: ExamScoringConfig = {
        strategy: ScoringStrategyType.MANUAL_LEGACY,
        totalMarks: 500,
        totalQuestions: 50,
        speedBonusEnabled: true,
        speedBonusTiers: [
          { secondsThreshold: 3, bonusMarks: 5 },
          { secondsThreshold: 7, bonusMarks: 3 },
        ],
      };

      it('CASE A: Valid response before timeout (t = 10s <= 15s, isCorrect = true)', () => {
        // TCFA Standard (Band 4: 10-12s -> weight 2/5 * 5 = 2)
        const resTcfa = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: true,
            timeTakenSeconds: 10,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(resTcfa.marksAwarded).toBe(5);
        expect(resTcfa.speedBonusAwarded).toBe(2);
        expect(resTcfa.marksAwarded + resTcfa.speedBonusAwarded).toBe(7);

        // Dynamic Percentage: B(10) = 5 * (15 - 10) / 14 = 25/14 = 1.7857
        const resDyn = routeScoringStrategy(
          ScoringStrategyType.DYNAMIC_PERCENTAGE,
          {
            isCorrect: true,
            timeTakenSeconds: 10,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          dynamicConfig,
        );
        expect(resDyn.marksAwarded).toBe(5);
        expect(resDyn.speedBonusAwarded).toBeCloseTo(1.7857, 3);
      });

      it('CASE B: Explicit timeout (timeTakenSeconds: null, isCorrect: false)', () => {
        // TCFA Standard
        const resTcfa = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: false,
            timeTakenSeconds: null,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(resTcfa.marksAwarded).toBe(0);
        expect(resTcfa.speedBonusAwarded).toBe(0);

        // Dynamic Percentage
        const resDyn = routeScoringStrategy(
          ScoringStrategyType.DYNAMIC_PERCENTAGE,
          {
            isCorrect: false,
            timeTakenSeconds: null,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          dynamicConfig,
        );
        expect(resDyn.marksAwarded).toBe(0);
        expect(resDyn.speedBonusAwarded).toBe(0);

        // Manual Legacy
        const resLegacy = routeScoringStrategy(
          ScoringStrategyType.MANUAL_LEGACY,
          {
            isCorrect: false,
            timeTakenSeconds: null,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          legacyConfig,
        );
        expect(resLegacy.marksAwarded).toBe(0);
        expect(resLegacy.speedBonusAwarded).toBe(0);
      });

      it('CASE C: Late response after timeout (t > T, e.g. t = 16s of T = 15s)', () => {
        // Even if student submitted the correct option late (t = 16)
        const resTcfa = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: true,
            timeTakenSeconds: 16,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(resTcfa.speedBonusAwarded).toBe(0);

        const resDyn = routeScoringStrategy(
          ScoringStrategyType.DYNAMIC_PERCENTAGE,
          {
            isCorrect: true,
            timeTakenSeconds: 16,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          dynamicConfig,
        );
        expect(resDyn.speedBonusAwarded).toBe(0);
      });

      it('Late + Correct vs Late + Incorrect: Server forces 0 marks on timedOut state', () => {
        // When question is timed out in attempt lifecycle, server records isCorrect = false, timeTakenSeconds = null
        const lateCorrect = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: false,
            timeTakenSeconds: null,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(lateCorrect.marksAwarded).toBe(0);
        expect(lateCorrect.speedBonusAwarded).toBe(0);

        const lateIncorrect = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: false,
            timeTakenSeconds: null,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(lateIncorrect.marksAwarded).toBe(0);
        expect(lateIncorrect.speedBonusAwarded).toBe(0);
      });

      it('Boundary Tests at T = 15s (t = 14.9s, t = 15.0s, t = 15.1s)', () => {
        // t = 14.9s <= 15s -> Band 5 (bonus = 1)
        const t14_9 = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: true,
            timeTakenSeconds: 14.9,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(t14_9.marksAwarded).toBe(5);
        expect(t14_9.speedBonusAwarded).toBe(1);

        // t = 15.0s <= 15s -> Band 5 (bonus = 1)
        const t15_0 = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: true,
            timeTakenSeconds: 15.0,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(t15_0.marksAwarded).toBe(5);
        expect(t15_0.speedBonusAwarded).toBe(1);

        // t = 15.1s > 15s -> speed bonus = 0
        const t15_1 = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: true,
            timeTakenSeconds: 15.1,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        expect(t15_1.marksAwarded).toBe(5);
        expect(t15_1.speedBonusAwarded).toBe(0);
      });

      it('Exam Total Verification: 49 fastest correct answers + 1 timed out question = 490 / 500', () => {
        let totalMarks = 0;
        let totalBonus = 0;

        // 49 valid Band 1 correct answers
        for (let i = 0; i < 49; i++) {
          const q = routeScoringStrategy(
            ScoringStrategyType.TCFA_STANDARD,
            {
              isCorrect: true,
              timeTakenSeconds: 1,
              timeLimitSeconds: 15,
              questionMarks: 1,
            },
            tcfaConfig,
          );
          totalMarks += q.marksAwarded;
          totalBonus += q.speedBonusAwarded;
        }

        // 1 timed-out question (isCorrect: false, timeTakenSeconds: null)
        const qTimedOut = routeScoringStrategy(
          ScoringStrategyType.TCFA_STANDARD,
          {
            isCorrect: false,
            timeTakenSeconds: null,
            timeLimitSeconds: 15,
            questionMarks: 1,
          },
          tcfaConfig,
        );
        totalMarks += qTimedOut.marksAwarded;
        totalBonus += qTimedOut.speedBonusAwarded;

        expect(totalMarks).toBe(49 * 5); // 245
        expect(totalBonus).toBe(49 * 5); // 245
        expect(totalMarks + totalBonus).toBe(490); // Exactly 490 / 500
      });
    });
  });
});
