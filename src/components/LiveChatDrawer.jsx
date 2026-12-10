import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';

export default function LiveChatDrawer({ messages, onSend, senderLabel, senderRole, senderColor }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [unread, setUnread] = useState(0);
  const bottomRef = useRef(null);
  const prevLenRef = useRef(messages.length);

  useEffect(() => {
    if (messages.length > prevLenRef.current) {
      if (!open) {
        setUnread((u) => u + (messages.length - prevLenRef.current));
      }
      prevLenRef.current = messages.length;
    }
    if (open && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const handleOpen = () => {
    setOpen(true);
    setUnread(0);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend({
      text: trimmed,
      senderLabel,
      senderRole,
      senderColor,
    });
    setText('');
  };

  return (
    <>
      {/* Floating Chat Toggle Button */}
      {!open && (
        <button
          type="button"
          onClick={handleOpen}
          className="fixed bottom-20 md:bottom-5 right-4 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-blue-700/90 hover:bg-blue-600 active:scale-95 text-white font-bold text-xs shadow-2xl border border-blue-400/30 transition cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Live Chat</span>
          {unread > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
              {unread}
            </span>
          )}
        </button>
      )}

      {/* Chat Drawer */}
      {open && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96 h-[440px] max-h-[75vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900/95 backdrop-blur-xl shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-slate-950/70">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-black text-white">Auction Live Chat</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {messages.length === 0 ? (
              <div className="text-center text-xs text-slate-500 py-10">
                No messages yet. Say hello to the room!
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="rounded-xl bg-slate-950/70 border border-white/5 px-3 py-2">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-white">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: m.senderColor || '#64748b' }}
                      />
                      {m.senderLabel}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="text-xs text-slate-200 break-words">{m.text}</div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-3 border-t border-white/10 bg-slate-950/70 flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Message as ${senderLabel}...`}
              maxLength={300}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-bold text-xs transition cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
