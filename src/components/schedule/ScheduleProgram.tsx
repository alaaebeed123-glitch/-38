import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Clock,
  Edit3,
  LayoutGrid,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { toArabicDigits } from '../../utils/mushafData';
import { useAnnotationActions } from '../annotation';
import { useStudentsDirectory } from '../students/studentStore';
import {
  addScheduleSessions,
  deleteScheduleSession,
  findScheduleConflicts,
  getDisplaySubjectLabel,
  getEndTime24,
  getTodayDayId,
  resetWeekStatuses,
  SCHEDULE_DAYS,
  SCHEDULE_STATUS_LABELS,
  SCHEDULE_SUBJECT_LABELS,
  timeToMinutes,
  updateScheduleSession,
  useWeeklySchedule,
  type ScheduleDayId,
  type ScheduleSession,
  type ScheduleSessionStatus,
  type ScheduleSubjectKind,
} from './scheduleStore';

type ScheduleViewMode = 'day' | 'week';

const SUBJECT_OPTIONS: ScheduleSubjectKind[] = [
  'mushaf',
  'reading',
  'tajweed',
  'books',
  'whiteboard',
  'custom',
];

const STATUS_OPTIONS: ScheduleSessionStatus[] = ['scheduled', 'done', 'postponed', 'absent'];
const DURATION_PRESETS = [30, 45, 60, 90];
const HOUR_ROW_HEIGHT = 64; // px per hour in Weekly Time-Grid

function formatArabicTime12(hhmm: string): string {
  const total = timeToMinutes(hhmm);
  const h24 = Math.floor(total / 60) % 24;
  const m = total % 60;
  const period = h24 >= 12 ? 'م' : 'ص';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const minStr = String(m).padStart(2, '0');
  return `${toArabicDigits(h12)}:${toArabicDigits(minStr)} ${period}`;
}

function formatHourAxisLabel(hour24: number): string {
  const period = hour24 >= 12 ? 'م' : 'ص';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${toArabicDigits(h12)} ${period}`;
}

function formatArabicDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) {
    return `${toArabicDigits(h)} س ${toArabicDigits(m)} د`;
  }
  if (h > 0) {
    return `${toArabicDigits(h)} ساعة`;
  }
  return `${toArabicDigits(m)} د`;
}

function formatMinutesDiff(mins: number): string {
  const safe = Math.max(1, Math.round(mins));
  if (safe < 60) {
    return `${toArabicDigits(safe)} دقيقة`;
  }
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) return `${toArabicDigits(h)} ${h === 1 ? 'ساعة' : 'ساعات'}`;
  return `${toArabicDigits(h)} س و${toArabicDigits(m)} د`;
}

interface EditorFormState {
  editingId: string | null;
  days: ScheduleDayId[];
  startTime: string;
  durationMin: number;
  studentSource: 'platform' | 'external';
  selectedStudentKey: string;
  externalStudentName: string;
  subjectKind: ScheduleSubjectKind;
  customSubject: string;
  note: string;
  status: ScheduleSessionStatus;
}

interface ScheduleProgramProps {
  isActive?: boolean;
}

export const ScheduleProgram: React.FC<ScheduleProgramProps> = ({ isActive = true }) => {
  const { setFallbackSurfaceId, setActiveTool } = useAnnotationActions();
  const sessions = useWeeklySchedule();
  const studentsDirectory = useStudentsDirectory();

  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const todayId = useMemo(() => getTodayDayId(nowDate), [nowDate]);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  // Default to "day" (Today's Agenda) for simplicity & immediate clarity
  const [viewMode, setViewMode] = useState<ScheduleViewMode>('day');
  const [selectedDayId, setSelectedDayId] = useState<ScheduleDayId>(() => getTodayDayId());

  const [openStatusMenuId, setOpenStatusMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetWeek, setConfirmResetWeek] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState<EditorFormState>({
    editingId: null,
    days: [todayId],
    startTime: '16:00',
    durationMin: 45,
    studentSource: studentsDirectory.length > 0 ? 'platform' : 'external',
    selectedStudentKey: studentsDirectory[0]?.key ?? '',
    externalStudentName: '',
    subjectKind: 'mushaf',
    customSubject: '',
    note: '',
    status: 'scheduled',
  });

  useEffect(() => {
    if (!isActive) return;
    setFallbackSurfaceId('schedule-shell');
    setActiveTool('cursor');
  }, [isActive, setFallbackSurfaceId, setActiveTool]);

  // Keep current-time line and live countdown updated every 30s only while visible
  useEffect(() => {
    if (!isActive) return;
    setNowDate(new Date());
    const id = window.setInterval(() => setNowDate(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [isActive]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(''), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    if (!isActive || !isModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isActive, isModalOpen]);

  useEffect(() => {
    if (!isActive || !openStatusMenuId) return;
    const onDocClick = () => setOpenStatusMenuId(null);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [isActive, openStatusMenuId]);

  const sessionsByDay = useMemo(() => {
    const map = new Map<ScheduleDayId, ScheduleSession[]>();
    for (const d of SCHEDULE_DAYS) map.set(d.id, []);
    for (const s of sessions) {
      map.get(s.day)?.push(s);
    }
    for (const d of SCHEDULE_DAYS) {
      map.get(d.id)?.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    }
    return map;
  }, [sessions]);

  const todaySessions = sessionsByDay.get(todayId) ?? [];
  const selectedDaySessions = sessionsByDay.get(selectedDayId) ?? [];
  const todayDayLabel = SCHEDULE_DAYS.find((d) => d.id === todayId)?.label ?? '';
  const selectedDayLabel = SCHEDULE_DAYS.find((d) => d.id === selectedDayId)?.label ?? '';

  // Live "Right Now / Next Up" status for Today
  const liveFocus = useMemo(() => {
    let activeNow: ScheduleSession | null = null;
    let nextUp: ScheduleSession | null = null;
    let remainingScheduled = 0;
    let doneToday = 0;

    for (const s of todaySessions) {
      if (s.status === 'done') doneToday += 1;
      if (s.status !== 'scheduled') continue;
      const start = timeToMinutes(s.startTime);
      const end = start + s.durationMin;
      if (nowMinutes >= start && nowMinutes < end) {
        activeNow = s;
        remainingScheduled += 1;
      } else if (start > nowMinutes) {
        if (!nextUp) nextUp = s;
        remainingScheduled += 1;
      }
    }

    return {
      activeNow,
      nextUp,
      remainingScheduled,
      doneToday,
      totalToday: todaySessions.length,
    };
  }, [todaySessions, nowMinutes]);

  const hasNonScheduled = useMemo(
    () => sessions.some((s) => s.status !== 'scheduled'),
    [sessions]
  );

  // Dynamic Hour Range for Weekly Time-Grid (cleanly bounds around sessions or 8 AM - 10 PM)
  const timeGridBounds = useMemo(() => {
    let minHour = 13;
    let maxHour = 22;
    if (sessions.length > 0) {
      let earliest = 24 * 60;
      let latest = 0;
      for (const s of sessions) {
        const st = timeToMinutes(s.startTime);
        const en = st + s.durationMin;
        if (st < earliest) earliest = st;
        if (en > latest) latest = en;
      }
      minHour = Math.max(6, Math.min(13, Math.floor(earliest / 60)));
      maxHour = Math.min(24, Math.max(22, Math.ceil(latest / 60)));
    }
    if (todayId) {
      const curH = Math.floor(nowMinutes / 60);
      if (curH >= 6 && curH < 24) {
        minHour = Math.min(minHour, Math.max(6, curH));
        maxHour = Math.max(maxHour, Math.min(24, curH + 1));
      }
    }
    const hours: number[] = [];
    for (let h = minHour; h < maxHour; h += 1) hours.push(h);
    return { minHour, maxHour, hours };
  }, [sessions, todayId, nowMinutes]);

  const formConflicts = useMemo(() => {
    if (!isModalOpen || form.days.length === 0) return [];
    const results: Array<{ dayLabel: string; session: ScheduleSession }> = [];
    for (const dayId of form.days) {
      const conflicts = findScheduleConflicts(
        sessions,
        dayId,
        form.startTime,
        form.durationMin,
        form.editingId ?? undefined
      );
      const dayLabel = SCHEDULE_DAYS.find((d) => d.id === dayId)?.label ?? '';
      for (const c of conflicts) {
        results.push({ dayLabel, session: c });
      }
    }
    return results;
  }, [isModalOpen, form.days, form.startTime, form.durationMin, form.editingId, sessions]);

  const openCreateModal = (initialDay?: ScheduleDayId, initialTime?: string) => {
    const hasStudents = studentsDirectory.length > 0;
    setFormError('');
    setForm({
      editingId: null,
      days: [initialDay ?? selectedDayId ?? todayId],
      startTime: initialTime ?? '16:00',
      durationMin: 45,
      studentSource: hasStudents ? 'platform' : 'external',
      selectedStudentKey: hasStudents ? studentsDirectory[0].key : '',
      externalStudentName: '',
      subjectKind: hasStudents ? 'mushaf' : 'custom',
      customSubject: '',
      note: '',
      status: 'scheduled',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (session: ScheduleSession) => {
    const hasPlatformMatch =
      !session.isExternalStudent &&
      Boolean(session.studentKey) &&
      studentsDirectory.some((s) => s.key === session.studentKey);

    setFormError('');
    setForm({
      editingId: session.id,
      days: [session.day],
      startTime: session.startTime,
      durationMin: session.durationMin,
      studentSource: hasPlatformMatch ? 'platform' : 'external',
      selectedStudentKey: hasPlatformMatch
        ? session.studentKey || ''
        : studentsDirectory[0]?.key ?? '',
      externalStudentName: hasPlatformMatch ? '' : session.studentName,
      subjectKind: session.subjectKind,
      customSubject: session.customSubject || '',
      note: session.note || '',
      status: session.status,
    });
    setIsModalOpen(true);
  };

  const toggleFormDay = (dayId: ScheduleDayId) => {
    setForm((prev) => {
      if (prev.editingId) return { ...prev, days: [dayId] };
      const exists = prev.days.includes(dayId);
      if (exists && prev.days.length === 1) return prev;
      return {
        ...prev,
        days: exists ? prev.days.filter((d) => d !== dayId) : [...prev.days, dayId],
      };
    });
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    let finalName = '';
    let finalKey: string | undefined;
    let isExternal = true;

    if (form.studentSource === 'platform' && studentsDirectory.length > 0) {
      const picked = studentsDirectory.find((s) => s.key === form.selectedStudentKey);
      if (!picked) {
        setFormError('اختر طالباً من القائمة أو انتقل لخيار «طالب خارجي».');
        return;
      }
      finalName = picked.name;
      finalKey = picked.key;
      isExternal = false;
    } else {
      finalName = form.externalStudentName.trim();
      if (!finalName) {
        setFormError('اكتب اسم الطالب أو المجموعة أولاً.');
        return;
      }
      const matched = studentsDirectory.find(
        (s) => s.name.trim().toLowerCase() === finalName.toLowerCase()
      );
      if (matched) {
        finalKey = matched.key;
        isExternal = false;
      }
    }

    if (form.subjectKind === 'custom' && !form.customSubject.trim()) {
      setFormError('اكتب اسم المادة أو نوع الحصة.');
      return;
    }

    if (form.days.length === 0) {
      setFormError('اختر يوماً واحداً على الأقل.');
      return;
    }

    if (form.editingId) {
      updateScheduleSession(form.editingId, {
        day: form.days[0],
        startTime: form.startTime,
        durationMin: form.durationMin,
        studentName: finalName,
        studentKey: finalKey,
        isExternalStudent: isExternal,
        subjectKind: form.subjectKind,
        customSubject: form.customSubject,
        note: form.note,
        status: form.status,
      });
      setToastMessage(`تم تعديل موعد ${finalName}`);
    } else {
      addScheduleSessions(
        form.days.map((day) => ({
          day,
          startTime: form.startTime,
          durationMin: form.durationMin,
          studentName: finalName,
          studentKey: finalKey,
          isExternalStudent: isExternal,
          subjectKind: form.subjectKind,
          customSubject: form.customSubject,
          note: form.note,
          status: 'scheduled',
        }))
      );
      setSelectedDayId(form.days[0]);
      setToastMessage(
        form.days.length > 1
          ? `تمت إضافة ${toArabicDigits(form.days.length)} حصص لـ ${finalName}`
          : `تمت إضافة حصة ${finalName}`
      );
    }

    setIsModalOpen(false);
  };

  const renderStatusControl = (session: ScheduleSession) => {
    const isMenuOpen = openStatusMenuId === session.id;
    return (
      <div className="sch-status-wrap" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`sch-status-btn is-status-${session.status}`}
          onClick={() => setOpenStatusMenuId((prev) => (prev === session.id ? null : session.id))}
          aria-expanded={isMenuOpen}
          title="تغيير حالة الحصة"
        >
          {session.status === 'done' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{SCHEDULE_STATUS_LABELS[session.status]}</span>
        </button>

        {isMenuOpen && (
          <div className="sch-status-popover" role="menu" aria-label="اختر حالة الحصة">
            {STATUS_OPTIONS.map((st) => (
              <button
                key={st}
                type="button"
                role="menuitem"
                className={`sch-status-option is-status-${st} ${
                  session.status === st ? 'is-selected' : ''
                }`.trim()}
                onClick={() => {
                  updateScheduleSession(session.id, { status: st });
                  setOpenStatusMenuId(null);
                }}
              >
                <span>{SCHEDULE_STATUS_LABELS[st]}</span>
                {session.status === st && <Check className="w-3.5 h-3.5" />}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const currentHourTopPx =
    ((nowMinutes - timeGridBounds.minHour * 60) / 60) * HOUR_ROW_HEIGHT;
  const showCurrentTimeLine =
    nowMinutes >= timeGridBounds.minHour * 60 && nowMinutes <= timeGridBounds.maxHour * 60;

  return (
    <main id="schedule-shell" className="sch-shell" aria-label="الجدول الأسبوعي للمعلم">
      {/* 1. Calm Hero / Today Focus Strip */}
      <section className="sch-hero-bar" aria-label="ملخص اليوم">
        <div className="sch-hero-info">
          <div className="sch-hero-title-row">
            <h2 className="sch-hero-title">
              {selectedDayId === todayId
                ? `حصص اليوم (${todayDayLabel})`
                : `حصص يوم ${selectedDayLabel}`}
            </h2>
            <span className="sch-hero-count">
              {selectedDaySessions.length === 0
                ? 'لا توجد حصص'
                : `${toArabicDigits(selectedDaySessions.length)} ${
                    selectedDaySessions.length === 1 ? 'حصة' : 'حصص'
                  }`}
            </span>
          </div>

          <p className="sch-hero-live">
            {liveFocus.activeNow ? (
              <>
                <span className="sch-live-highlight">حصة جارية الآن:</span>{' '}
                <strong>{liveFocus.activeNow.studentName}</strong> ·{' '}
                {getDisplaySubjectLabel(liveFocus.activeNow)} · متبقي{' '}
                {formatMinutesDiff(
                  timeToMinutes(liveFocus.activeNow.startTime) +
                    liveFocus.activeNow.durationMin -
                    nowMinutes
                )}
              </>
            ) : liveFocus.nextUp ? (
              <>
                الحصة القادمة اليوم: <strong>{liveFocus.nextUp.studentName}</strong> · الساعة{' '}
                {formatArabicTime12(liveFocus.nextUp.startTime)} (بعد{' '}
                {formatMinutesDiff(timeToMinutes(liveFocus.nextUp.startTime) - nowMinutes)})
              </>
            ) : liveFocus.totalToday > 0 ? (
              `انتهت حصص اليوم (${toArabicDigits(liveFocus.doneToday)} من ${toArabicDigits(
                liveFocus.totalToday
              )} تمّت).`
            ) : (
              'يومك فارغ حالياً — اضغط «+ حصة» لإضافة موعد جديد.'
            )}
          </p>
        </div>

        <div className="sch-hero-controls">
          <div className="sch-view-toggle" role="tablist" aria-label="طريقة العرض">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'day'}
              className={`sch-view-tab ${viewMode === 'day' ? 'is-active' : ''}`.trim()}
              onClick={() => setViewMode('day')}
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>اليوم</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'week'}
              className={`sch-view-tab ${viewMode === 'week' ? 'is-active' : ''}`.trim()}
              onClick={() => setViewMode('week')}
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              <span>الأسبوع كامل</span>
            </button>
          </div>

          {hasNonScheduled && !confirmResetWeek && (
            <button
              type="button"
              className="sch-quiet-btn"
              onClick={() => setConfirmResetWeek(true)}
              title="بدء أسبوع جديد وتصفير حالات الحصص إلى مجدولة"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>أسبوع جديد</span>
            </button>
          )}

          {confirmResetWeek && (
            <div className="sch-confirm-strip" role="alert">
              <span>تصفير حالات الأسبوع؟</span>
              <button
                type="button"
                className="sch-confirm-yes"
                onClick={() => {
                  resetWeekStatuses();
                  setConfirmResetWeek(false);
                  setToastMessage('تم تجهيز الجدول لأسبوع جديد');
                }}
              >
                نعم
              </button>
              <button
                type="button"
                className="sch-confirm-no"
                onClick={() => setConfirmResetWeek(false)}
              >
                إلغاء
              </button>
            </div>
          )}

          <button
            type="button"
            id="schedule-add-session-btn"
            className="sch-add-btn"
            onClick={() => openCreateModal(selectedDayId)}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>حصة جديدة</span>
          </button>
        </div>
      </section>

      {toastMessage && (
        <div className="sch-toast" role="status" aria-live="polite">
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 2. View Mode A: Serene Focused Day Agenda (Default) */}
      {viewMode === 'day' && (
        <section className="sch-day-workspace" aria-label="جدول اليوم">
          {/* 7-Day Selector Bar */}
          <div className="sch-days-strip" role="tablist" aria-label="أيام الأسبوع">
            {SCHEDULE_DAYS.map((day) => {
              const count = sessionsByDay.get(day.id)?.length ?? 0;
              const isToday = day.id === todayId;
              const isSelected = day.id === selectedDayId;
              return (
                <button
                  key={day.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`sch-day-pill ${isSelected ? 'is-selected' : ''} ${
                    isToday ? 'is-today' : ''
                  }`.trim()}
                  onClick={() => setSelectedDayId(day.id)}
                >
                  <span className="sch-day-pill-name">
                    {day.label}
                    {isToday && ' (اليوم)'}
                  </span>
                  <span className="sch-day-pill-count">
                    {count > 0 ? `${toArabicDigits(count)}` : '—'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Day Agenda List */}
          {selectedDaySessions.length === 0 ? (
            <div className="sch-empty-card">
              <div className="sch-empty-icon" aria-hidden="true">
                <CalendarDays className="w-7 h-7" />
              </div>
              <h3 className="sch-empty-title">
                {selectedDayId === todayId
                  ? 'لا توجد حصص مجدولة لليوم'
                  : `لا توجد حصص يوم ${selectedDayLabel}`}
              </h3>
              <p className="sch-empty-desc">
                أضف موعد حصة مع أي طالب (من المنصة أو خارجها) وسيظهر هنا مرتباً حسب الساعة.
              </p>
              <button
                type="button"
                className="sch-add-btn"
                onClick={() => openCreateModal(selectedDayId)}
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>إضافة حصة ليوم {selectedDayLabel}</span>
              </button>
            </div>
          ) : (
            <div className="sch-agenda-list">
              {selectedDaySessions.map((session, idx) => {
                const startMins = timeToMinutes(session.startTime);
                const endMins = startMins + session.durationMin;
                const endTime = getEndTime24(session.startTime, session.durationMin);
                const isLiveNow =
                  selectedDayId === todayId &&
                  session.status === 'scheduled' &&
                  nowMinutes >= startMins &&
                  nowMinutes < endMins;
                const prevSession = idx > 0 ? selectedDaySessions[idx - 1] : null;
                const gapAfterPrev = prevSession
                  ? startMins - (timeToMinutes(prevSession.startTime) + prevSession.durationMin)
                  : 0;
                const isDeleting = confirmDeleteId === session.id;

                return (
                  <React.Fragment key={session.id}>
                    {gapAfterPrev >= 15 && (
                      <div className="sch-gap-divider">
                        <span>فراغ {formatMinutesDiff(gapAfterPrev)}</span>
                      </div>
                    )}

                    <article
                      className={`sch-agenda-row is-status-${session.status} ${
                        isLiveNow ? 'is-live' : ''
                      }`.trim()}
                    >
                      {/* Time Column */}
                      <div className="sch-agenda-time-col">
                        <span className="sch-agenda-start" dir="ltr">
                          {formatArabicTime12(session.startTime)}
                        </span>
                        <span className="sch-agenda-end" dir="ltr">
                          إلى {formatArabicTime12(endTime)}
                        </span>
                      </div>

                      {/* Main Info Column */}
                      <div className="sch-agenda-main">
                        <div className="sch-agenda-title-line">
                          <h3 className="sch-agenda-student">{session.studentName}</h3>
                          {isLiveNow && <span className="sch-now-tag">جارية الآن</span>}
                        </div>

                        <div className="sch-agenda-meta">
                          <span>{getDisplaySubjectLabel(session)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatArabicDuration(session.durationMin)}</span>
                          {session.isExternalStudent && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="sch-external-label">طالب خارجي</span>
                            </>
                          )}
                          {session.note && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="sch-agenda-note">{session.note}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Right Actions */}
                      <div className="sch-agenda-actions">
                        {isDeleting ? (
                          <div className="sch-inline-delete" role="alert">
                            <span>حذف؟</span>
                            <button
                              type="button"
                              className="sch-confirm-danger"
                              onClick={() => {
                                deleteScheduleSession(session.id);
                                setConfirmDeleteId(null);
                                setToastMessage(`تم حذف حصة ${session.studentName}`);
                              }}
                            >
                              نعم
                            </button>
                            <button
                              type="button"
                              className="sch-confirm-no"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              لا
                            </button>
                          </div>
                        ) : (
                          <>
                            {renderStatusControl(session)}
                            <button
                              type="button"
                              className="sch-icon-btn"
                              onClick={() => openEditModal(session)}
                              title="تعديل"
                              aria-label={`تعديل حصة ${session.studentName}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              className="sch-icon-btn is-danger"
                              onClick={() => setConfirmDeleteId(session.id)}
                              title="حذف"
                              aria-label={`حذف حصة ${session.studentName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. View Mode B: True Proportional Weekly Time-Grid */}
      {viewMode === 'week' && (
        <section className="sch-timegrid-shell" aria-label="الشبكة الزمنية الأسبوعية">
          <div className="sch-timegrid-scroll">
            {/* Header Row: Time Corner + 7 Days */}
            <div className="sch-timegrid-header">
              <div className="sch-timegrid-corner">الساعة</div>
              {SCHEDULE_DAYS.map((day) => {
                const count = sessionsByDay.get(day.id)?.length ?? 0;
                const isToday = day.id === todayId;
                return (
                  <div
                    key={day.id}
                    className={`sch-timegrid-day-hdr ${isToday ? 'is-today' : ''}`.trim()}
                  >
                    <button
                      type="button"
                      className="sch-timegrid-day-btn"
                      onClick={() => {
                        setSelectedDayId(day.id);
                        setViewMode('day');
                      }}
                      title={`عرض جدول يوم ${day.label} بالتفصيل`}
                    >
                      <span className="sch-timegrid-day-name">{day.label}</span>
                      <span className="sch-timegrid-day-sub">
                        {isToday ? 'اليوم' : count > 0 ? `${toArabicDigits(count)} حصة` : 'فارغ'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Body Grid: Hour Labels + 7 Proportional Day Columns */}
            <div
              className="sch-timegrid-body"
              style={{
                height: `${timeGridBounds.hours.length * HOUR_ROW_HEIGHT}px`,
              }}
            >
              {/* Hour Axis Column */}
              <div className="sch-timegrid-hours-col" aria-hidden="true">
                {timeGridBounds.hours.map((hour) => (
                  <div
                    key={hour}
                    className="sch-timegrid-hour-label"
                    style={{ height: `${HOUR_ROW_HEIGHT}px` }}
                  >
                    <span>{formatHourAxisLabel(hour)}</span>
                  </div>
                ))}
              </div>

              {/* 7 Day Tracks */}
              {SCHEDULE_DAYS.map((day) => {
                const daySessions = sessionsByDay.get(day.id) ?? [];
                const isToday = day.id === todayId;

                return (
                  <div
                    key={day.id}
                    className={`sch-timegrid-col ${isToday ? 'is-today' : ''}`.trim()}
                  >
                    {/* Clickable Hour Slots */}
                    {timeGridBounds.hours.map((hour) => {
                      const timeStr = `${String(hour).padStart(2, '0')}:00`;
                      return (
                        <button
                          key={hour}
                          type="button"
                          className="sch-timegrid-slot-btn"
                          style={{ height: `${HOUR_ROW_HEIGHT}px` }}
                          onClick={() => openCreateModal(day.id, timeStr)}
                          title={`إضافة حصة يوم ${day.label} الساعة ${formatHourAxisLabel(hour)}`}
                          aria-label={`إضافة حصة يوم ${day.label} الساعة ${formatHourAxisLabel(hour)}`}
                        >
                          <Plus className="sch-slot-plus w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      );
                    })}

                    {/* Current Time Indicator Line on Today */}
                    {isToday && showCurrentTimeLine && (
                      <div
                        className="sch-current-time-line"
                        style={{ top: `${currentHourTopPx}px` }}
                        aria-hidden="true"
                      />
                    )}

                    {/* Positioned Class Events */}
                    {daySessions.map((session) => {
                      const startMins = timeToMinutes(session.startTime);
                      const topPx =
                        ((startMins - timeGridBounds.minHour * 60) / 60) * HOUR_ROW_HEIGHT;
                      const heightPx = Math.max(
                        34,
                        (session.durationMin / 60) * HOUR_ROW_HEIGHT - 3
                      );
                      const isCompact = heightPx < 54;

                      return (
                        <button
                          key={session.id}
                          type="button"
                          className={`sch-event-block is-status-${session.status} ${
                            isCompact ? 'is-compact' : ''
                          }`.trim()}
                          style={{
                            top: `${topPx + 1}px`,
                            height: `${heightPx}px`,
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(session);
                          }}
                          title={`${session.studentName} · ${getDisplaySubjectLabel(
                            session
                          )} · ${formatArabicTime12(session.startTime)} (${formatArabicDuration(
                            session.durationMin
                          )})`}
                        >
                          <span className="sch-event-time" dir="ltr">
                            {formatArabicTime12(session.startTime)}
                          </span>
                          <span className="sch-event-title">{session.studentName}</span>
                          {!isCompact && (
                            <span className="sch-event-sub">
                              {getDisplaySubjectLabel(session)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. Add / Edit Class Modal */}
      {isModalOpen && (
        <div
          className="sch-modal-backdrop"
          onClick={() => setIsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sch-modal-title"
        >
          <div className="sch-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="sch-modal-head">
              <div>
                <h2 id="sch-modal-title" className="sch-modal-title">
                  {form.editingId ? 'تعديل موعد الحصة' : 'إضافة حصة جديدة'}
                </h2>
                <p className="sch-modal-sub">
                  اختر طالباً من المنصة أو اكتب اسم أي طالب ومادة خارجية مباشرة.
                </p>
              </div>
              <button
                type="button"
                className="sch-modal-close"
                onClick={() => setIsModalOpen(false)}
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <form className="sch-modal-form" onSubmit={handleSubmitForm}>
              {/* Student */}
              <div className="sch-form-group">
                <div className="sch-form-label-row">
                  <label className="sch-form-label">الطالب</label>
                  {studentsDirectory.length > 0 && (
                    <div className="sch-source-toggle" role="group" aria-label="نوع الطالب">
                      <button
                        type="button"
                        className={`sch-source-btn ${
                          form.studentSource === 'platform' ? 'is-active' : ''
                        }`.trim()}
                        onClick={() =>
                          setForm((prev) => ({ ...prev, studentSource: 'platform' }))
                        }
                      >
                        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>من طلاب المنصة</span>
                      </button>
                      <button
                        type="button"
                        className={`sch-source-btn ${
                          form.studentSource === 'external' ? 'is-active' : ''
                        }`.trim()}
                        onClick={() =>
                          setForm((prev) => ({ ...prev, studentSource: 'external' }))
                        }
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>طالب خارجي</span>
                      </button>
                    </div>
                  )}
                </div>

                {form.studentSource === 'platform' && studentsDirectory.length > 0 ? (
                  <select
                    className="sch-form-input"
                    value={form.selectedStudentKey}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, selectedStudentKey: e.target.value }))
                    }
                  >
                    {studentsDirectory.map((stu) => (
                      <option key={stu.key} value={stu.key}>
                        {stu.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    className="sch-form-input"
                    value={form.externalStudentName}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, externalStudentName: e.target.value }))
                    }
                    placeholder="اكتب اسم الطالب أو المجموعة..."
                    autoFocus
                  />
                )}
              </div>

              {/* Day(s) */}
              <div className="sch-form-group">
                <label className="sch-form-label">
                  {form.editingId ? 'اليوم' : 'الأيام (يمكن اختيار أكثر من يوم)'}
                </label>
                <div className="sch-days-picker">
                  {SCHEDULE_DAYS.map((d) => {
                    const selected = form.days.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        className={`sch-day-chip ${selected ? 'is-selected' : ''}`.trim()}
                        onClick={() => toggleFormDay(d.id)}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time & Duration */}
              <div className="sch-form-row">
                <div className="sch-form-group">
                  <label className="sch-form-label" htmlFor="sch-start-time">
                    وقت البداية ({formatArabicTime12(form.startTime)})
                  </label>
                  <input
                    id="sch-start-time"
                    type="time"
                    dir="ltr"
                    className="sch-form-input"
                    value={form.startTime}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, startTime: e.target.value || '16:00' }))
                    }
                    required
                  />
                </div>

                <div className="sch-form-group">
                  <label className="sch-form-label" htmlFor="sch-duration-min">
                    المدة ({formatArabicDuration(form.durationMin)})
                  </label>
                  <div className="sch-duration-row">
                    {DURATION_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        className={`sch-duration-btn ${
                          form.durationMin === mins ? 'is-active' : ''
                        }`.trim()}
                        onClick={() => setForm((prev) => ({ ...prev, durationMin: mins }))}
                      >
                        {toArabicDigits(mins)} د
                      </button>
                    ))}
                    <input
                      id="sch-duration-min"
                      type="number"
                      min={10}
                      max={240}
                      step={5}
                      className="sch-duration-custom"
                      value={form.durationMin}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setForm((prev) => ({
                          ...prev,
                          durationMin: Number.isFinite(val) && val > 0 ? val : 30,
                        }));
                      }}
                      aria-label="مدة مخصصة بالدقائق"
                    />
                  </div>
                </div>
              </div>

              {/* Conflict Alert */}
              {formConflicts.length > 0 && (
                <div className="sch-conflict-alert" role="status">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <strong>تنبيه تعارض مواعيد:</strong>{' '}
                    {formConflicts.slice(0, 2).map((c, idx) => (
                      <span key={`${c.session.id}-${idx}`}>
                        {idx > 0 ? ' · ' : ''}
                        {c.dayLabel} مع «{c.session.studentName}» (
                        {formatArabicTime12(c.session.startTime)})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Subject */}
              <div className="sch-form-group">
                <label className="sch-form-label">المادة أو البرنامج</label>
                <div className="sch-subjects-grid">
                  {SUBJECT_OPTIONS.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className={`sch-subject-btn ${
                        form.subjectKind === kind ? 'is-active' : ''
                      }`.trim()}
                      onClick={() => setForm((prev) => ({ ...prev, subjectKind: kind }))}
                    >
                      {SCHEDULE_SUBJECT_LABELS[kind]}
                    </button>
                  ))}
                </div>

                {form.subjectKind === 'custom' && (
                  <input
                    type="text"
                    className="sch-form-input"
                    value={form.customSubject}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, customSubject: e.target.value }))
                    }
                    placeholder="اكتب اسم المادة (مثلاً: لغة عربية، إنجليزي، تأسيس...)"
                  />
                )}
              </div>

              {/* Status when Editing */}
              {form.editingId && (
                <div className="sch-form-group">
                  <label className="sch-form-label">حالة الحصة</label>
                  <div className="sch-edit-status-row">
                    {STATUS_OPTIONS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`sch-duration-btn ${
                          form.status === st ? 'is-active' : ''
                        }`.trim()}
                        onClick={() => setForm((prev) => ({ ...prev, status: st }))}
                      >
                        {SCHEDULE_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Note */}
              <div className="sch-form-group">
                <label className="sch-form-label" htmlFor="sch-note-input">
                  ملاحظة (اختياري)
                </label>
                <input
                  id="sch-note-input"
                  type="text"
                  className="sch-form-input"
                  value={form.note}
                  onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="مثال: مراجعة الجزء الثلاثين أو ملاحظة للدرس..."
                />
              </div>

              {formError && <p className="sch-form-error">{formError}</p>}

              <footer className="sch-modal-foot">
                {form.editingId && (
                  <button
                    type="button"
                    className="sch-modal-delete-btn"
                    onClick={() => {
                      if (form.editingId) {
                        deleteScheduleSession(form.editingId);
                        setToastMessage('تم حذف الحصة');
                        setIsModalOpen(false);
                      }
                    }}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>حذف الحصة</span>
                  </button>
                )}

                <div className="sch-modal-foot-left">
                  <button
                    type="button"
                    className="sch-quiet-btn"
                    onClick={() => setIsModalOpen(false)}
                  >
                    إلغاء
                  </button>
                  <button type="submit" className="sch-add-btn">
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{form.editingId ? 'حفظ التعديلات' : 'حفظ'}</span>
                  </button>
                </div>
              </footer>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};

export default ScheduleProgram;
