export interface CustomerInfo {
  id: string;
  name: string | null;
}

export interface CitationItem {
  doc_slug: string;
  title: string;
  section: string;
  snippet: string;
  score: number;
}

export type MessageRole = 'user' | 'assistant';
export type InputMode = 'text' | 'voice';
export type MessageOutcome = 'answered' | 'honest_refusal' | 'error' | null;
export type DeliveryStatus = 'sending' | 'sent' | 'failed';

export interface ChatMessage {
  id: string;
  client_message_id: string;
  role: MessageRole;
  input_mode: InputMode;
  content: string;
  voice_audio_url: string | null;
  tts_audio_url: string | null;
  citations: CitationItem[];
  outcome: MessageOutcome;
  created_at: string | null;
  deliveryStatus?: DeliveryStatus;
}

export interface HistoryResponse {
  conversation_id: string;
  customer: CustomerInfo;
  messages: ChatMessage[];
}

export interface SendMessageResponse {
  status: 'accepted' | 'duplicate';
  user_message_id: string;
  assistant_message_id: string;
}

export interface VoiceMessageResponse {
  status: 'accepted' | 'duplicate';
  user_message_id: string;
  assistant_message_id: string;
  transcript: string;
  voice_audio_url: string | null;
}

export interface TtsResponse {
  audio_url: string;
  cached: boolean;
}
