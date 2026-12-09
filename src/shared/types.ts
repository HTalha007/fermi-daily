export type QuestionDefinition = {
  id: string;
  day: number;
  index: number; // 1..7
  prompt: string;
  unit: string;
  truth: number;
  truthDisplay: string;
  sliderMin: number;
  sliderMax: number;
  source: string;
  fermiHint: string;
};

export type PublicQuestion = Omit<
  QuestionDefinition,
  'truth' | 'truthDisplay' | 'source' | 'fermiHint'
>;

export type ScoreInput = {
  low: number;
  high: number;
  truth: number;
  prevCount: number;
  prevHits: number;
  isLate?: boolean;
  elapsedSeconds?: number;
};

export type ScoreResult = {
  hit: boolean;
  widthDecades: number;
  distanceDecades: number;
  closeness: number;
  priorHitRate: number;
  baseScore: number;
  multiplier: number;
  penalty: number;
  rawScore: number;
  elapsedSeconds: number;
  timeFactor: number;
  isLate: boolean;
  score: number;
};

export type CommunityStats = {
  priorCount: number;
  priorHits: number;
  totalCount: number;
  totalHits: number;
  histogramBins: number[];
  medianEstimate: number | null;
};

export type QuestionReveal = {
  questionId: string;
  low: number;
  high: number;
  truth: number;
  truthDisplay: string;
  source: string;
  fermiHint: string;
  breakdown: ScoreResult;
  community: CommunityStats;
  submittedAt: number;
};

export type StreakInfo = {
  current: number;
  best: number;
  lastDay: number | null;
  completedDays: number;
};

export type DayCompletionStatus = 'empty' | 'catchup' | 'live';

export type DayAvailability = 'live' | 'catchup' | 'locked';

export type WeekDaySummary = {
  dayOfWeek: number; // 1..7
  puzzleNumber: number;
  availability: DayAvailability;
  completion: DayCompletionStatus;
  answeredCount: number;
  totalQuestions: number;
  totalScore: number;
};

export type CalibrationLabel =
  | 'Calibrating'
  | 'Well-calibrated'
  | 'Overconfident'
  | 'Cautious';

export type BiasDirection = 'balanced' | 'low' | 'high';

export type CalibrationProfile = {
  totalAnswered: number;
  totalHits: number;
  hitRate: number;
  avgWidthDecades: number;
  avgSignedBias: number;
  biasDirection: BiasDirection;
  label: CalibrationLabel;
};

export type DailyStanding = {
  rank: number;
  totalPlayers: number;
  topPercent: number;
};

export type GameStateResponse = {
  postId: string;
  subredditName: string;
  username: string;
  dayIndex: number;
  puzzleNumber: number;
  postPuzzleNumber: number;
  isLate: boolean;
  dateLabel: string;
  serverNow: number;
  questionStarts: Record<string, number>;
  weekDays: WeekDaySummary[];
  questions: PublicQuestion[];
  reveals: Record<string, QuestionReveal>;
  completed: boolean;
  totalScore: number;
  hitsCount: number;
  streak: StreakInfo;
  calibration: CalibrationProfile;
  dailyStanding: DailyStanding | null;
  shareText: string;
};

export type StartQuestionRequest = {
  puzzleNumber?: number;
  questionId: string;
};

export type StartQuestionResponse = {
  questionId: string;
  startedAt: number;
  serverNow: number;
};

export type SubmitEstimateRequest = {
  questionId: string;
  low: number;
  high: number;
  puzzleNumber?: number;
};

export type SubmitEstimateResponse = {
  reveal: QuestionReveal;
  isLate: boolean;
  completed: boolean;
  totalScore: number;
  hitsCount: number;
  streak: StreakInfo;
  weekDays: WeekDaySummary[];
  calibration: CalibrationProfile;
  dailyStanding: DailyStanding | null;
  shareText: string;
  alreadySubmitted: boolean;
};

export type LeaderboardPeriod = 'day' | 'month' | 'all';

export type LeaderboardEntry = {
  rank: number;
  userId: string;
  username: string;
  score: number;
  isCurrentUser: boolean;
};

export type LeaderboardResponse = {
  period: LeaderboardPeriod;
  scopeLabel: string;
  periodLabel: string;
  entries: LeaderboardEntry[];
  currentUser: LeaderboardEntry | null;
  totalPlayers: number;
};

export type ApiErrorResponse = {
  status: 'error';
  message: string;
};
