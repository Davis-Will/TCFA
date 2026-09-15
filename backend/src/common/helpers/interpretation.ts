export enum FluencyLevelLabel {
  LOW = 'LOW',
  MODERATE = 'MODERATE',
  HIGH = 'HIGH',
  EXCEPTIONAL = 'EXCEPTIONAL',
}

export function getFluencyLevel(score: number): FluencyLevelLabel {
  if (score >= 85) return FluencyLevelLabel.EXCEPTIONAL;
  if (score >= 70) return FluencyLevelLabel.HIGH;
  if (score >= 50) return FluencyLevelLabel.MODERATE;
  return FluencyLevelLabel.LOW;
}

export function getFluencyLabel(level: FluencyLevelLabel): string {
  switch (level) {
    case FluencyLevelLabel.EXCEPTIONAL:
      return 'Exceptional';
    case FluencyLevelLabel.HIGH:
      return 'High';
    case FluencyLevelLabel.MODERATE:
      return 'Moderate';
    case FluencyLevelLabel.LOW:
      return 'Low';
  }
}

export interface GradingRuleScaleItem {
  grade: string;
  minScore: number;
  remark: string;
}

export function getFluencyRemarkFromScale(
  score: number,
  gradingScale?: GradingRuleScaleItem[] | null,
): string {
  if (gradingScale && Array.isArray(gradingScale) && gradingScale.length > 0) {
    const sorted = [...gradingScale].sort((a, b) => b.minScore - a.minScore);
    for (const rule of sorted) {
      if (score >= rule.minScore) {
        return rule.remark || rule.grade;
      }
    }
    return (
      sorted[sorted.length - 1]?.remark ||
      sorted[sorted.length - 1]?.grade ||
      'N/A'
    );
  }
  return 'N/A';
}

export function getFluencyDescription(
  level: FluencyLevelLabel,
  metrics: { accuracy: number; speedScore: number; consistency: number },
): string {
  const { accuracy, speedScore, consistency } = metrics;
  switch (level) {
    case FluencyLevelLabel.EXCEPTIONAL:
      return `The student demonstrates exceptional cognitive fluency — combining outstanding accuracy (${accuracy}%) with rapid and highly consistent responses. They process information quickly and accurately across all question types.`;
    case FluencyLevelLabel.HIGH:
      return `The student shows strong cognitive fluency with good accuracy (${accuracy}%) and above-average response speed. Their consistent performance indicates solid understanding and quick thinking.`;
    case FluencyLevelLabel.MODERATE:
      return `The student's cognitive fluency is moderate. Accuracy (${accuracy}%) is adequate but response speed (speed score: ${speedScore}) or consistency (${consistency}%) suggests room for improvement through timed practice.`;
    case FluencyLevelLabel.LOW:
      return `The student's cognitive fluency needs development. Accuracy (${accuracy}%) and response efficiency are below expectations. Focused practice on foundational concepts and timed drills is recommended.`;
  }
}

export function getFluencyRecommendations(
  level: FluencyLevelLabel,
  metrics: { accuracy: number; speedScore: number; consistency: number },
): string[] {
  const { accuracy, speedScore, consistency } = metrics;
  const recs: string[] = [];

  if (accuracy < 60) {
    recs.push(
      'Review core concepts and practice similar questions untimed first',
    );
  }
  if (speedScore < 40) {
    recs.push('Practice with timed drills to improve processing speed');
  }
  if (consistency < 50) {
    recs.push('Work on maintaining steady pacing across all questions');
  }
  if (level === FluencyLevelLabel.LOW) {
    recs.push(
      'Consider targeted remediation on weak topics identified in this exam',
    );
  }
  if (level === FluencyLevelLabel.MODERATE) {
    recs.push(
      'Focus on consistency — aim to complete all questions within the time limits',
    );
  }
  if (level === FluencyLevelLabel.HIGH) {
    recs.push(
      'Challenge yourself with advanced problems to reach exceptional fluency',
    );
  }
  if (level === FluencyLevelLabel.EXCEPTIONAL) {
    recs.push(
      'Explore enrichment activities and peer tutoring to deepen mastery',
    );
  }
  return recs;
}

export function interpretExamMetrics(metrics: {
  accuracy: number;
  speedScore: number;
  consistency: number;
}): {
  level: FluencyLevelLabel;
  title: string;
  content: string;
  recommendations: string[];
} {
  const level = getFluencyLevel(
    Math.round(
      metrics.accuracy * 0.5 +
        metrics.speedScore * 0.4 +
        metrics.consistency * 0.1,
    ),
  );
  return {
    level,
    title: `Cognitive Fluency: ${getFluencyLabel(level)}`,
    content: getFluencyDescription(level, metrics),
    recommendations: getFluencyRecommendations(level, metrics),
  };
}
