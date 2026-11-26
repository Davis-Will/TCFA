import { ScoringConfigClient } from './scoring-config-client';

export const metadata = {
  title: 'Cognitive Fluency Configuration | SPIP',
  description: 'Configure the weighting used by the SPIP Cognitive Fluency Index across the platform.',
};

export default function ScoringConfigurationPage() {
  return <ScoringConfigClient />;
}
