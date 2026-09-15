import { ScoringConfigClient } from './scoring-config-client';

export const metadata = {
  title: 'Cognitive Fluency Configuration | TCFA',
  description: 'Configure the weighting used by the TCFA Cognitive Fluency Index across the platform.',
};

export default function ScoringConfigurationPage() {
  return <ScoringConfigClient />;
}
