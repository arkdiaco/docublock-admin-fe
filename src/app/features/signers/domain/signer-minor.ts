export const ADULT_AGE = 18;

export const REPRESENTATIVE_RELATIONS = ['padre', 'madre', 'tutor', 'otro'] as const;

export type RepresentativeRelation = (typeof REPRESENTATIVE_RELATIONS)[number];

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const partsOf = (day: string): [number, number, number] | null => {
  const match = DAY.exec(day.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
};

export const isMinorBirth = (birth: string, today: string): boolean => {
  const born = partsOf(birth);
  const now = partsOf(today);
  if (!born || !now) return false;
  const [year, month, day] = born;
  const [nowYear, nowMonth, nowDay] = now;
  const beforeBirthday = nowMonth < month || (nowMonth === month && nowDay < day);
  return nowYear - year - (beforeBirthday ? 1 : 0) < ADULT_AGE;
};

export const todayIso = (now: Date = new Date()): string => {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
