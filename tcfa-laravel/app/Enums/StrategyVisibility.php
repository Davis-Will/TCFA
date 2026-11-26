<?php

namespace App\Enums;

enum StrategyVisibility: string { case HIDDEN = 'HIDDEN'; case READ_ONLY = 'READ_ONLY'; case TEACHER_CONFIGURABLE = 'TEACHER_CONFIGURABLE'; case GLOBALLY_ENFORCED = 'GLOBALLY_ENFORCED'; }
