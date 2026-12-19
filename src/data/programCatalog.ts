import {
  BookMarked,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Gamepad2,
  GraduationCap,
  Layers,
  PenTool,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type ProgramCategoryId = 'learning' | 'spaces' | 'management';

export type AcademyProgramView =
  | 'mushaf'
  | 'tajweed'
  | 'reading'
  | 'books'
  | 'whiteboard'
  | 'games'
  | 'students'
  | 'schedule'
  | 'reports';

export interface ProgramCategoryMeta {
  id: ProgramCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ProgramCatalogItem {
  id: AcademyProgramView;
  category: ProgramCategoryId;
  navDomId: string;
  cardDomId: string;
  cardThemeClass: string;
  label: string;
  navLabel: string;
  description: string;
  icon: LucideIcon;
  keywords: string;
}

export const PROGRAM_CATEGORIES: ReadonlyArray<ProgramCategoryMeta> = [
  {
    id: 'learning',
    label: 'التعليم والمكتبة',
    shortLabel: 'التعليم والمكتبة',
    description: 'القرآن الكريم والتجويد والتأسيس القرائي ومكتبة الكتب',
  },
  {
    id: 'spaces',
    label: 'السبورة والألعاب',
    shortLabel: 'السبورة والألعاب',
    description: 'مساحات مستقلة للشرح التفاعلي والألعاب التعليمية',
  },
  {
    id: 'management',
    label: 'إدارة الحلقة والمتابعة',
    shortLabel: 'إدارة الحلقة',
    description: 'ملفات الطلاب والجدول الأسبوعي وتوثيق التقارير',
  },
];

export const PROGRAM_CATALOG: ReadonlyArray<ProgramCatalogItem> = [
  {
    id: 'mushaf',
    category: 'learning',
    navDomId: 'nav-mushaf-btn',
    cardDomId: 'gateway-mushaf-card',
    cardThemeClass: 'is-mushaf',
    label: 'المصحف الشريف',
    navLabel: 'المصحف الشريف',
    description: 'مصحف المدينة (٦٠٤ صفحة) بالتلاوة والتفسير وألوان التجويد وأدوات المعلم.',
    icon: BookOpen,
    keywords: 'قران قرآن مصحف تلاوة تفسير ايات سورة',
  },
  {
    id: 'tajweed',
    category: 'learning',
    navDomId: 'nav-tajweed-btn',
    cardDomId: 'gateway-tajweed-card',
    cardThemeClass: 'is-tajweed',
    label: 'برنامج التجويد',
    navLabel: 'برنامج التجويد',
    description: 'شرح مرئي لأحكام التجويد ومخارج الحروف مع تمارين وتطبيق على المصحف.',
    icon: GraduationCap,
    keywords: 'تجويد احكام قلقلة نون ميم لثوية مخارج',
  },
  {
    id: 'reading',
    category: 'learning',
    navDomId: 'nav-reading-btn',
    cardDomId: 'gateway-reading-card',
    cardThemeClass: 'is-reading',
    label: 'التدريب القرائي',
    navLabel: 'التدريب القرائي',
    description: 'منهج متدرج لتأسيس القراءة العربية بالحركات والمدود والسكون والتنوين.',
    icon: Layers,
    keywords: 'قراءة نور بيان حروف حركات مدود سكون تنوين تاسيس',
  },
  {
    id: 'books',
    category: 'learning',
    navDomId: 'nav-books-btn',
    cardDomId: 'gateway-books-card',
    cardThemeClass: 'is-books',
    label: 'المكتبة والكتب',
    navLabel: 'المكتبة والكتب',
    description: 'فتح كتب PDF والمناهج والمذكرات والشرح المباشر عليها بالأقلام مع حفظ التقدم.',
    icon: BookMarked,
    keywords: 'كتب مكتبة pdf مذكرات مناهج كتاب',
  },
  {
    id: 'whiteboard',
    category: 'spaces',
    navDomId: 'nav-whiteboard-btn',
    cardDomId: 'gateway-whiteboard-card',
    cardThemeClass: 'is-whiteboard',
    label: 'السبورة التفاعلية',
    navLabel: 'السبورة التفاعلية',
    description: 'مساحة شرح متكاملة متعددة الصفحات للكتابة الحرة وإدراج الآيات وتصدير الدروس PDF.',
    icon: PenTool,
    keywords: 'سبورة رسم كتابة لوحة شرح',
  },
  {
    id: 'games',
    category: 'spaces',
    navDomId: 'nav-games-btn',
    cardDomId: 'gateway-games-card',
    cardThemeClass: 'is-games',
    label: 'الألعاب التعليمية',
    navLabel: 'الألعاب التعليمية',
    description: 'قسم تفاعلي مستقل لألعاب الذكاء والتحدي للطلاب أثناء الحصة أو للترفيه الهادف.',
    icon: Gamepad2,
    keywords: 'العاب لعبة تفاعل تحدي اربعة صف ذكاء',
  },
  {
    id: 'students',
    category: 'management',
    navDomId: 'nav-students-btn',
    cardDomId: 'gateway-students-card',
    cardThemeClass: 'is-students',
    label: 'ملف الطالب',
    navLabel: 'ملف الطالب',
    description: 'متابعة موحدة لمواضع التوقف في المصحف والدروس وسجل تقارير كل طالب.',
    icon: Users,
    keywords: 'طلاب طالب ملف سجل متابعة',
  },
  {
    id: 'schedule',
    category: 'management',
    navDomId: 'nav-schedule-btn',
    cardDomId: 'gateway-schedule-card',
    cardThemeClass: 'is-schedule',
    label: 'الجدول الأسبوعي',
    navLabel: 'الجدول الأسبوعي',
    description: 'ترتيب جدول الحصص الأسبوعي من السبت للجمعة لطلاب المنصة أو أي طلاب ومواد خارجية.',
    icon: CalendarDays,
    keywords: 'جدول حصص اسبوعي مواعيد اوقات',
  },
  {
    id: 'reports',
    category: 'management',
    navDomId: 'nav-reports-btn',
    cardDomId: 'gateway-reports-card',
    cardThemeClass: 'is-reports',
    label: 'تقارير الحصص',
    navLabel: 'تقارير الحصص',
    description: 'توثيق الحصة بالتقاط الآيات والعلامات من المصحف وتصدير التقرير PDF.',
    icon: ClipboardCheck,
    keywords: 'تقارير تقرير حصة توثيق واجب pdf',
  },
];

export function normalizeArabicQuery(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}
