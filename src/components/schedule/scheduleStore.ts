import { useSyncExternalStore } from 'react';

export const WEEKLY_SCHEDULE_STORAGE_KEY = 'safara_weekly_schedule_v1';

export type ScheduleDayId =
  | 'saturday'
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday';

export type ScheduleSessionStatus = 'scheduled' | 'done' | 'postponed' | 'absent';

export type ScheduleSubjectKind =
  | 'mushaf'
  | 'reading'
  | 'tajweed'
  | 'books'
  | 'whiteboard'
  | 'custom';

export interface ScheduleSession {
  id: string;
  day: ScheduleDayId;
  startTime: string; // HH:MM (24h, e.g. "17:00")
  durationMin: number; // e.g. 30, 45, 60
  studentName: string;
  studentKey?: string; // linked student key if picked from Students directory
  isExternalStudent: boolean;
  subjectKind: ScheduleSubjectKind;
  customSubject?: string;
  note: string;
  status: ScheduleSessionStatus;
  createdAt: number;
  updatedAt: number;
}

export interface ScheduleDayMeta {
  id: ScheduleDayId;
  label: string;
  shortLabel: string;
  jsDayIndex: number; // 0 = Sunday ... 6 = Saturday
}

export const SCHEDULE_DAYS: ReadonlyArray<ScheduleDayMeta> = [
  { id: 'saturday', label: 'السبت', shortLabel: 'سبت', jsDayIndex: 6 },
  { id: 'sunday', label: 'الأحد', shortLabel: 'أحد', jsDayIndex: 0 },
  { id: 'monday', label: 'الإثنين', shortLabel: 'إثنين', jsDayIndex: 1 },
  { id: 'tuesday', label: 'الثلاثاء', shortLabel: 'ثلاثاء', jsDayIndex: 2 },
  { id: 'wednesday', label: 'الأربعاء', shortLabel: 'أربعاء', jsDayIndex: 3 },
  { id: 'thursday', label: 'الخميس', shortLabel: 'خميس', jsDayIndex: 4 },
  { id: 'friday', label: 'الجمعة', shortLabel: 'جمعة', jsDayIndex: 5 },
];

export const SCHEDULE_SUBJECT_LABELS: Record<ScheduleSubjectKind, string> = {
  mushaf: 'المصحف الشريف',
  reading: 'التدريب القرائي',
  tajweed: 'برنامج التجويد',
  books: 'المكتبة والكتب',
  whiteboard: 'السبورة التفاعلية',
  custom: 'مادة أخرى / خارجية',
};

export const SCHEDULE_STATUS_LABELS: Record<ScheduleSessionStatus, string> = {
  scheduled: 'مجدولة',
  done: 'تمّت',
  postponed: 'مؤجلة',
  absent: 'غياب',
};

const VALID_DAYS = new Set<string>(SCHEDULE_DAYS.map((d) => d.id));
const VALID_STATUSES = new Set<string>(['scheduled', 'done', 'postponed', 'absent']);
const VALID_SUBJECTS = new Set<string>([
  'mushaf',
  'reading',
  'tajweed',
  'books',
  'whiteboard',
  'custom',
]);

let listeners: Array<() => void> = [];
let cachedRaw: string | null = null;
let cachedSessions: ScheduleSession[] = [];

function notifyListeners() {
  for (const fn of listeners) fn();
}

function createScheduleId(): string {
  return `sch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function timeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return 0;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return h * 60 + m;
}

export function minutesToTime24(totalMins: number): string {
  const clamped = ((totalMins % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getEndTime24(startTime: string, durationMin: number): string {
  return minutesToTime24(timeToMinutes(startTime) + Math.max(5, durationMin));
}

export function getTodayDayId(now: Date = new Date()): ScheduleDayId {
  const jsDay = now.getDay();
  const found = SCHEDULE_DAYS.find((d) => d.jsDayIndex === jsDay);
  return found ? found.id : 'saturday';
}

function normalizeRecord(raw: unknown): ScheduleSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const studentName = typeof obj.studentName === 'string' ? obj.studentName.trim() : '';
  if (!studentName) return null;

  const day =
    typeof obj.day === 'string' && VALID_DAYS.has(obj.day)
      ? (obj.day as ScheduleDayId)
      : 'saturday';
  const startTime =
    typeof obj.startTime === 'string' && /^\d{2}:\d{2}$/.test(obj.startTime)
      ? obj.startTime
      : '16:00';
  const durationRaw = Number(obj.durationMin);
  const durationMin =
    Number.isFinite(durationRaw) && durationRaw >= 5 && durationRaw <= 360
      ? Math.round(durationRaw)
      : 45;
  const subjectKind =
    typeof obj.subjectKind === 'string' && VALID_SUBJECTS.has(obj.subjectKind)
      ? (obj.subjectKind as ScheduleSubjectKind)
      : 'mushaf';
  const status =
    typeof obj.status === 'string' && VALID_STATUSES.has(obj.status)
      ? (obj.status as ScheduleSessionStatus)
      : 'scheduled';

  const now = Date.now();
  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : createScheduleId(),
    day,
    startTime,
    durationMin,
    studentName,
    studentKey: typeof obj.studentKey === 'string' && obj.studentKey ? obj.studentKey : undefined,
    isExternalStudent: Boolean(obj.isExternalStudent),
    subjectKind,
    customSubject: typeof obj.customSubject === 'string' ? obj.customSubject.trim() : '',
    note: typeof obj.note === 'string' ? obj.note.trim() : '',
    status,
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
  };
}

export function getScheduleSessionsSnapshot(): ScheduleSession[] {
  if (typeof window === 'undefined') return cachedSessions;
  try {
    const raw = window.localStorage.getItem(WEEKLY_SCHEDULE_STORAGE_KEY);
    if (raw === cachedRaw) return cachedSessions;
    cachedRaw = raw;
    if (!raw) {
      cachedSessions = [];
      return cachedSessions;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedSessions = [];
      return cachedSessions;
    }
    cachedSessions = parsed
      .map(normalizeRecord)
      .filter((item): item is ScheduleSession => item !== null);
    return cachedSessions;
  } catch {
    return cachedSessions;
  }
}

function writeScheduleSessions(sessions: ScheduleSession[]) {
  cachedSessions = sessions;
  if (typeof window !== 'undefined') {
    try {
      const serialized = JSON.stringify(sessions);
      cachedRaw = serialized;
      window.localStorage.setItem(WEEKLY_SCHEDULE_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota errors
    }
  }
  notifyListeners();
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener);
  if (typeof window !== 'undefined') {
    const onStorage = (e: StorageEvent) => {
      if (e.key === WEEKLY_SCHEDULE_STORAGE_KEY) {
        notifyListeners();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners = listeners.filter((l) => l !== listener);
      window.removeEventListener('storage', onStorage);
    };
  }
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function useWeeklySchedule(): ScheduleSession[] {
  return useSyncExternalStore(subscribe, getScheduleSessionsSnapshot, () => []);
}

export interface ScheduleSessionInput {
  day: ScheduleDayId;
  startTime: string;
  durationMin: number;
  studentName: string;
  studentKey?: string;
  isExternalStudent: boolean;
  subjectKind: ScheduleSubjectKind;
  customSubject?: string;
  note?: string;
  status?: ScheduleSessionStatus;
}

export function addScheduleSessions(inputs: ScheduleSessionInput[]): ScheduleSession[] {
  const current = getScheduleSessionsSnapshot();
  const now = Date.now();
  const created: ScheduleSession[] = [];
  for (const input of inputs) {
    const name = input.studentName.trim();
    if (!name) continue;
    created.push({
      id: createScheduleId(),
      day: input.day,
      startTime: input.startTime,
      durationMin: Math.max(5, Math.min(360, Math.round(input.durationMin))),
      studentName: name,
      studentKey: input.studentKey || undefined,
      isExternalStudent: input.isExternalStudent,
      subjectKind: input.subjectKind,
      customSubject: input.subjectKind === 'custom' ? (input.customSubject || '').trim() : '',
      note: (input.note || '').trim(),
      status: input.status ?? 'scheduled',
      createdAt: now,
      updatedAt: now,
    });
  }
  if (created.length === 0) return [];
  writeScheduleSessions([...current, ...created]);
  return created;
}

export function updateScheduleSession(
  id: string,
  patch: Partial<ScheduleSessionInput>
): ScheduleSession | null {
  const current = getScheduleSessionsSnapshot();
  let updatedItem: ScheduleSession | null = null;
  const next = current.map((item) => {
    if (item.id !== id) return item;
    const subjectKind = patch.subjectKind ?? item.subjectKind;
    updatedItem = {
      ...item,
      day: patch.day ?? item.day,
      startTime: patch.startTime ?? item.startTime,
      durationMin:
        patch.durationMin !== undefined
          ? Math.max(5, Math.min(360, Math.round(patch.durationMin)))
          : item.durationMin,
      studentName:
        patch.studentName !== undefined ? patch.studentName.trim() || item.studentName : item.studentName,
      studentKey: patch.studentKey !== undefined ? patch.studentKey || undefined : item.studentKey,
      isExternalStudent:
        patch.isExternalStudent !== undefined ? patch.isExternalStudent : item.isExternalStudent,
      subjectKind,
      customSubject:
        subjectKind === 'custom'
          ? (patch.customSubject !== undefined ? patch.customSubject : item.customSubject || '').trim()
          : '',
      note: patch.note !== undefined ? patch.note.trim() : item.note,
      status: patch.status ?? item.status,
      updatedAt: Date.now(),
    };
    return updatedItem;
  });
  if (updatedItem) {
    writeScheduleSessions(next);
  }
  return updatedItem;
}

export function deleteScheduleSession(id: string): void {
  const current = getScheduleSessionsSnapshot();
  const next = current.filter((item) => item.id !== id);
  if (next.length !== current.length) {
    writeScheduleSessions(next);
  }
}

export function resetWeekStatuses(): void {
  const current = getScheduleSessionsSnapshot();
  const now = Date.now();
  const next = current.map((item) =>
    item.status === 'scheduled' ? item : { ...item, status: 'scheduled' as const, updatedAt: now }
  );
  writeScheduleSessions(next);
}

export function findScheduleConflicts(
  sessions: ReadonlyArray<ScheduleSession>,
  day: ScheduleDayId,
  startTime: string,
  durationMin: number,
  excludeId?: string
): ScheduleSession[] {
  const newStart = timeToMinutes(startTime);
  const newEnd = newStart + Math.max(5, durationMin);
  return sessions.filter((item) => {
    if (excludeId && item.id === excludeId) return false;
    if (item.day !== day) return false;
    const existingStart = timeToMinutes(item.startTime);
    const existingEnd = existingStart + item.durationMin;
    return newStart < existingEnd && newEnd > existingStart;
  });
}

export function getDisplaySubjectLabel(session: Pick<ScheduleSession, 'subjectKind' | 'customSubject'>): string {
  if (session.subjectKind === 'custom') {
    return session.customSubject?.trim() || 'حصة خارجية';
  }
  return SCHEDULE_SUBJECT_LABELS[session.subjectKind];
}

export function getCachedScheduleSummary(): {
  totalCount: number;
  todayCount: number;
  nextSessionLabel?: string;
} {
  const sessions = getScheduleSessionsSnapshot();
  if (sessions.length === 0) {
    return { totalCount: 0, todayCount: 0 };
  }
  const todayId = getTodayDayId();
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const todaySessions = sessions
    .filter((s) => s.day === todayId)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const upcoming = todaySessions.find(
    (s) => s.status === 'scheduled' && timeToMinutes(s.startTime) + s.durationMin >= nowMins
  );

  return {
    totalCount: sessions.length,
    todayCount: todaySessions.length,
    nextSessionLabel: upcoming ? upcoming.studentName : undefined,
  };
}
