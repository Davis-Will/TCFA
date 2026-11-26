<?php

namespace App\Enums;

enum ScoringStrategyType: string { case MANUAL_LEGACY = 'MANUAL_LEGACY'; case TCFA_STANDARD = 'TCFA_STANDARD'; case DYNAMIC_PERCENTAGE = 'DYNAMIC_PERCENTAGE'; }
