import type { ExportFileFormat } from '../../annotation/AnnotationContext';

export type TajweedBookletTheme = 'light' | 'royal';
export type TajweedBookletScope = 'full' | 'homework';

export interface TajweedBookletOptions {
  theme: TajweedBookletTheme;
  includeAnswers: boolean;
  scope?: TajweedBookletScope;
  format?: ExportFileFormat;
}

export interface TajweedExportProvider {
  topicId: string;
  topicTitle: string;
  pageCount: number;
  renderBookletPages: (
    options: TajweedBookletOptions
  ) => Promise<{
    pages: HTMLElement[];
    backgroundHex: string;
    filename: string;
    cleanup: () => void;
  }>;
}
