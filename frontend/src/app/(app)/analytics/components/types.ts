export type SubView =
  | 'dashboard'
  | 'performance'
  | 'assessment'
  | 'question'
  | 'student'
  | 'teacher'
  | 'class'
  | 'class-arm'
  | 'subject'
  | 'school'
  | 'attendance'
  | 'time'
  | 'trend'
  | 'ranking'
  | 'progress'
  | 'reports-export'
  | 'formula-reference';

export interface SelectOption {
  id: string;
  name: string;
}

export interface AIInsight {
  title: string;
  message: string;
  badge: string;
  type: string;
}

export interface SubjectBreakdownItem {
  subject: string;
  attempts: number;
  avgScorePct: number;
  avgSpeedSeconds: number;
  avgFluencyScore: number;
}

export interface QuestionAnalysisItem {
  id: string;
  examTitle: string;
  subject: string;
  questionText: string;
  difficulty: string;
  marks: number;
  totalAttempts: number;
  correctPct: number;
  incorrectPct: number;
  unansweredPct: number;
  accuracyPct: number;
  timeoutPct: number;
  mostSelectedWrongOption: string;
  isAtRisk: boolean;
}

export interface StudentAnalysisItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  class: string;
  arm: string | null;
  completedExams: number;
  avgAccuracy: number;
  avgFluency: number;
  status: string;
}

export interface ClassAnalysisItem {
  id: string;
  name?: string;
  className?: string;
  armName?: string;
  studentsCount: number;
  examsCount: number;
  completedAttemptsCount?: number;
  completedAttempts?: number;
  averageScorePct?: number;
  averageAccuracyPct?: number;
  passRatePct?: number;
  failRatePct?: number;
  averageTimeSeconds?: number;
}

export interface SchoolAnalysisItem {
  id: string;
  name: string;
  code: string;
  studentsCount: number;
  teachersCount: number;
  classesCount: number;
  examsCount: number;
  completedAttempts: number;
  averageAccuracyPct: number;
  averageFluencyScore: number;
}

export interface TrendPointItem {
  label: string;
  attempts: number;
  accuracyPct: number;
  fluencyScore: number;
}

export interface LeaderboardItem {
  rank: number;
  studentId: string;
  name: string;
  className: string;
  completedExams: number;
  avgAccuracyPct: number;
  fluencyScore: number;
}

export interface ReportExportRow {
  attemptId: string;
  studentName: string;
  studentEmail: string;
  className: string;
  examTitle: string;
  subject: string;
  status: string;
  scoreObtained: number;
  totalMarks: number;
  scorePercentage: number;
  passed: boolean;
  accuracyPct: number;
  speedSeconds: number;
  fluencyScore: number;
  date: string;
}

export interface ExamAnalysisItem {
  id: string;
  title: string;
  subject: string;
  className: string;
  status: string;
  totalQuestions: number;
  attemptsCount: number;
  durationMinutes: number;
}

export interface TeacherAnalysisItem {
  id: string;
  name: string;
  email: string;
  assignedClasses?: string;
  assignedSubjects?: string;
  examsCount: number;
  attemptsCount: number;
  studentsAssessed?: number;
  averageScorePct: number;
  averageAccuracyPct?: number;
  averageResponseTimeSeconds?: number;
  fluencyIndex?: number;
  rating: string;
}

export interface AnalyticsData {
  role?: string;
  totals?: {
    exams?: number;
    totalExams?: number;
    totalAttempts?: number;
    completedAttempts?: number;
    teachers?: number;
    students?: number;
  };
  metrics?: {
    averageScore: number;
    passRate: number;
    failRate: number;
    completionRate: number;
    averageTimeSeconds: number;
    fluencyScore: number;
  };
  statusBreakdown?: Record<string, number>;
  aiInsights?: AIInsight[];
  distributionBands?: {
    failing: number;
    average: number;
    good: number;
    mastery: number;
  };
  subjectBreakdown?: SubjectBreakdownItem[];
  exams?: ExamAnalysisItem[];
  questions?: QuestionAnalysisItem[];
  items?: StudentAnalysisItem[];
  teachers?: TeacherAnalysisItem[];
  classes?: ClassAnalysisItem[];
  arms?: ClassAnalysisItem[];
  schools?: SchoolAnalysisItem[];
  points?: TrendPointItem[];
  trends?: TrendPointItem[];
  leaderboard?: LeaderboardItem[];
  rankings?: LeaderboardItem[];
  rows?: ReportExportRow[];
  recordCount?: number;
}

export const CHART_COLORS = {
  indigo: '#6366f1',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  sky: '#0ea5e9',
  violet: '#8b5cf6',
  purple: '#8b5cf6',
  teal: '#14b8a6',
  orange: '#f97316',
};

export const PIE_PALETTE = [
  CHART_COLORS.indigo,
  CHART_COLORS.emerald,
  CHART_COLORS.amber,
  CHART_COLORS.rose,
  CHART_COLORS.sky,
  CHART_COLORS.violet,
  CHART_COLORS.teal,
  CHART_COLORS.orange,
];

export const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e4e4e7',
  borderRadius: '12px',
  fontSize: '11px',
  fontWeight: 700,
  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
  color: '#09090b',
  padding: '8px 12px',
};
