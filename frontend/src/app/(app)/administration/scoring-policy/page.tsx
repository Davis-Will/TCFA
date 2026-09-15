import { ScoringPolicyClient } from './scoring-policy-client';

export const metadata = {
  title: 'Exam Scoring Strategy Management | TCFA',
  description: 'Centralized administration of exam scoring models, speed pools, speed bands, and strategy governance.',
};

export default function ScoringPolicyPage() {
  return <ScoringPolicyClient />;
}