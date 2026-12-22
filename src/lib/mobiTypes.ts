export interface MobiImage {
  index: number;
  rec: number;
  mime: string;
  data: string;
}

export interface MobiStats {
  format: string;
  compression: string;
  encoding: string;
  textRecords: number;
  images: number;
}

export interface MobiBook {
  ok: true;
  sourceType?: 'mobi' | 'epub';
  title: string;
  author: string;
  publisher: string;
  description: string;
  isbn: string;
  language: string;
  rights: string;
  html: string;
  coverIndex: number | null;
  images: MobiImage[];
  stats: MobiStats;
  warnings: string[];
}

export interface MobiFailure {
  ok: false;
  error: string;
}

export type MobiResult = MobiBook | MobiFailure;

export interface MobiWorkerRequest {
  id: number;
  bytes: ArrayBuffer;
}

export interface MobiWorkerResponse {
  id: number;
  result?: MobiResult;
  error?: string;
}
