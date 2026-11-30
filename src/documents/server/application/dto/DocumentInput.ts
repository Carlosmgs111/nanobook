export interface DocumentInput {
  id?: string;
  expectedRevision?: number;
  path: string;
  title: string;
  description: string;
  content: string;
  author?: string;
  cover?: string;
  tags?: string[];
  draft?: boolean;
  position?: number;
}
