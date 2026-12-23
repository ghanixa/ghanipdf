export type PageSourceKind = 'pdf' | 'image' | 'blank';

export interface SourceDocument {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  colorTag: string;
}

export interface PageItem {
  id: string;
  /** 'pdf' = page from an uploaded PDF, 'image' = standalone image page, 'blank' = solid color blank page */
  kind: PageSourceKind;
  /** Source document ID if kind === 'pdf' */
  sourceDocId?: string;
  /** 0-based page index inside sourceDocId if kind === 'pdf' */
  sourcePageIndex?: number;
  /** Image bytes & mime if kind === 'image' */
  imageBytes?: Uint8Array;
  imageMime?: 'image/png' | 'image/jpeg';
  imageDataUrl?: string;
  /** Solid background hex color if kind === 'blank' (e.g., '#ffffff', '#000000', '#1d4ed8') */
  blankColor?: string;
  /** Width/Height in PDF points (72 dpi) for blank/image pages, or cached from source PDF */
  widthPt: number;
  heightPt: number;
  /** Visual rotation in degrees: 0 | 90 | 180 | 270 */
  rotation: 0 | 90 | 180 | 270;
  /** Display label e.g. filename */
  sourceName: string;
  colorTag: string;
}

export interface HighlightAnnotation {
  id: string;
  type: 'highlight';
  pageId: string;
  /** Normalized 0..1 coordinates from top-left of visual page */
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
}

export interface WhiteoutAnnotation {
  id: string;
  type: 'whiteout';
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface SignatureAnnotation {
  id: string;
  type: 'signature';
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Transparent PNG data URL (already background-removed & recolored) */
  dataUrl: string;
  label?: string;
}

export type TextFontFamily = 'Helvetica' | 'TimesRoman' | 'Courier';
export type TextAlign = 'left' | 'center' | 'right';

export interface TextAnnotation {
  id: string;
  type: 'text';
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontFamily: TextFontFamily;
  bold?: boolean;
  italic?: boolean;
  textAlign?: TextAlign;
  textColor: string;
  /** Whether to render inside a box (fill + optional border) or without a box */
  hasBox: boolean;
  boxFillColor: string;
  boxFillOpacity: number;
  boxBorderColor: string;
  boxBorderWidth: number;
}

export type Annotation =
  | HighlightAnnotation
  | WhiteoutAnnotation
  | SignatureAnnotation
  | TextAnnotation;

export type EditorTool = 'select' | 'highlight' | 'whiteout' | 'text' | 'signature';

export type PageNumberPosition =
  | 'bottom-right'
  | 'bottom-center'
  | 'bottom-left'
  | 'top-right'
  | 'top-center'
  | 'top-left';

export type PageNumberFormat = 'num' | 'num-of-total' | 'page-num-of-total';

export interface PageNumberConfig {
  enabled: boolean;
  format: PageNumberFormat;
  prefix: string;
  position: PageNumberPosition;
  fontSize: number;
  color: string;
  startAt: number;
}

export interface WatermarkConfig {
  enabled: boolean;
  kind: 'text' | 'image';
  text: string;
  imageDataUrl: string;
  color: string;
  opacity: number;
  fontSize: number;
  angle: number;
  position: 'center' | 'bottom-right';
}

export interface SignaturePreset {
  id: string;
  name: string;
  /** Original raw image dataUrl (before recolor) or drawn dataUrl */
  rawDataUrl: string;
  /** Processed transparent PNG dataUrl with current threshold & ink color */
  processedDataUrl: string;
  inkColor: string;
  threshold: number;
  aspectRatio: number;
}
