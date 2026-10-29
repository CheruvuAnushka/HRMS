export interface RatingCriterionDefinition {
  key: string;
  label: string;
  description: string;
  icon?: string;
}

export const RATING_CRITERIA: RatingCriterionDefinition[] = [
  {
    key: 'timingScore',
    label: 'Timing (Shift Punctuality)',
    description: 'Adherence to shift start and end times, on-time arrivals, and minimal late marks.',
  },
  {
    key: 'presentScore',
    label: 'Present (Attendance & Regularity)',
    description: 'Consistency of attendance, minimal unplanned absenteeism, and notice for leaves.',
  },
  {
    key: 'dressingSenseScore',
    label: 'Dressing Sense & Grooming',
    description: 'Professional attire, cleanliness, and adherence to company dress code.',
  },
  {
    key: 'behaviorScore',
    label: 'Behavior & Attitude',
    description: 'Interpersonal conduct with colleagues, superiors, clients, and positivity in the workplace.',
  },
  {
    key: 'disciplineScore',
    label: 'Discipline & Workplace Decorum',
    description: 'Adherence to organizational policies, rules, compliance, and professional ethics.',
  },
  {
    key: 'workingScore',
    label: 'Working (Task Quality & Speed)',
    description: 'Completing assigned tasks on time, accuracy, high quality, and minimal errors (manager evaluated).',
  },
  {
    key: 'reportingScore',
    label: 'Reporting & Communication',
    description: 'Regular and transparent status reporting to reporting manager and clear communication.',
  },
  {
    key: 'leadershipScore',
    label: 'Leadership & Ownership',
    description: 'Demonstrating responsibility, stepping up during challenges, taking ownership, and guiding peers.',
  },
  {
    key: 'salaryIncrementScore',
    label: 'Salary Increment Recommendation',
    description: 'Manager rating/scale recommendation for future increment consideration.',
  },
  {
    key: 'initiativeScore',
    label: 'New Initiative / Ideas',
    description: 'Proactiveness, problem-solving, innovative suggestions, and driving improvements.',
  },
];

export interface RatingConfig {
  cycleType: 'CALENDAR' | 'FISCAL'; // CALENDAR: Jan-Dec, FISCAL: Apr-Mar
  targetMonth: 'LAST_MONTH' | 'CURRENT_MONTH';
  windowStartDay: number; // 1 - 31
  windowEndDay: number;   // 1 - 31
  allowLateSubmissionByDefault?: boolean;
}

export const DEFAULT_RATING_CONFIG: RatingConfig = {
  cycleType: 'CALENDAR',
  targetMonth: 'LAST_MONTH',
  windowStartDay: 1,
  windowEndDay: 7,
  allowLateSubmissionByDefault: false,
};

export interface SubmitRatingDTO {
  employeeId: string;
  month: number;
  year: number;
  timingScore: number;
  presentScore: number;
  dressingSenseScore: number;
  behaviorScore: number;
  disciplineScore: number;
  workingScore: number;
  reportingScore: number;
  leadershipScore: number;
  salaryIncrementScore: number;
  initiativeScore: number;
  feedback?: string;
}

