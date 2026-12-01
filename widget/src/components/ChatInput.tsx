import { FormEvent, useState } from 'react';
import { Send } from 'lucide-react';
import { VoiceRecorder } from './VoiceRecorder';

interface ChatInputProps {
  disabled: boolean;
  brandColor: string;
  onSendText: (text: string) => Promise<void>;
  onSendVoice: (blob: Blob) => Promise<void>;
}

export function ChatInput({ disabled, brandColor, onSendText, onSendVoice }: ChatInputProps) {
  const [text, setText] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    const next = text;
    setText('');
    await onSendText(next);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex shrink-0 items-center gap-2 border-t border-[#EEEEEE] bg-white px-4 py-3"
    >
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={disabled}
        placeholder="Напишите сообщение..."
        className="h-10 min-w-0 flex-1 rounded-[12px] border border-[#EAEAEA] bg-[#FAFAFB] px-3.5 text-[14px] text-[#171717] placeholder:text-[#737373] outline-none transition focus:border-slate-400 focus:bg-white disabled:bg-[#F5F5F7] disabled:text-[#737373]"
      />
      <VoiceRecorder disabled={disabled} onSendVoice={onSendVoice} />
      <button
        type="submit"
        disabled={disabled || !text.trim()}
        aria-label="Send message"
        style={!disabled && text.trim() ? { backgroundColor: brandColor } : undefined}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#6347F5] text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-[#D4D4D8] disabled:text-white"
      >
        <Send className="h-4 w-4" />
      </button>
    </form>
  );
}
