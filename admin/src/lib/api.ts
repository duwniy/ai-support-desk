export interface AdminMetrics {
  total_conversations: number;
  total_messages: number;
  user_messages: number;
  assistant_messages: number;
  voice_messages: number;
  honest_refusals: number;
  kb_documents: number;
  kb_chunks: number;
}

export interface KBDocumentItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  product_line: string;
  chunk_count: number;
  updated_at: string | null;
}

export interface ConversationSummary {
  id: string;
  customer_id: string;
  control_mode?: 'ai' | 'human_requested' | 'human';
  message_count: number;
  last_message_preview: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface CitationItem {
  doc_slug: string;
  title: string;
  section: string;
  snippet: string;
  score: number;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  input_mode: 'text' | 'voice';
  outcome: 'answered' | 'honest_refusal' | 'error' | null;
  citations: CitationItem[];
  created_at: string | null;
}

export interface StaffSessionInfo {
  token: string;
  email: string;
  role: 'admin' | 'operator';
  tenant_slug: string;
  tenant_name: string;
}

export const ADMIN_JWT_KEY = 'admin_jwt';
export const ADMIN_EMAIL_KEY = 'admin_email';
export const ADMIN_SESSION_KEY = 'admin_staff_session';

export class UnauthorizedError extends Error {
  constructor() {
    super('Unauthorized');
  }
}

export async function adminFetch(
  path: string,
  init: RequestInit = {},
  onUnauthorized?: () => void
): Promise<Response> {
  const token = sessionStorage.getItem(ADMIN_JWT_KEY);
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...init, headers });
  if (res.status === 401) {
    sessionStorage.removeItem(ADMIN_JWT_KEY);
    sessionStorage.removeItem(ADMIN_EMAIL_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    onUnauthorized?.();
    throw new UnauthorizedError();
  }
  return res;
}
