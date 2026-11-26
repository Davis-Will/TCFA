<?php

namespace App\Enums;

enum RoleCode: string { case SUPER_ADMIN = 'SUPER_ADMIN'; case SCHOOL_ADMIN = 'SCHOOL_ADMIN'; case FORM_TEACHER = 'FORM_TEACHER'; case TEACHER = 'TEACHER'; case STUDENT = 'STUDENT'; }
