<?php

namespace App\Enums;

enum AssessmentType: string { case EXAMINATION = 'EXAMINATION'; case TEST = 'TEST'; case CONTINUOUS_ASSESSMENT = 'CONTINUOUS_ASSESSMENT'; case ASSIGNMENT = 'ASSIGNMENT'; case QUIZ = 'QUIZ'; case ESSAY = 'ESSAY'; case PRACTICAL = 'PRACTICAL'; case OTHER = 'OTHER'; }
