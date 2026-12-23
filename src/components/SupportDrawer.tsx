import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Send, Ticket, X } from 'lucide-react';
import type {
  AppTarget,
  SupportChatMessage,
  SupportTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../types/studio';
import { formatRelativeTime } from '../utils/studioLogic';
import { filterTicketsByStatus, validateSupportMessage, validateTicketInput } from '../utils/supportLogic';

import type { SiteLang } from './WebsiteHome';

interface SupportDrawerProps {
  isOpen: boolean;
  projectName: string;
  target: AppTarget;
  lang?: SiteLang;
  pendingQuestion?: string | null;
  onClearPendingQuestion?: () => void;
  onClose: () => void;
}

const STARTER_QUESTIONS_BY_LANG: Record<SiteLang, string[]> = {
  ar: [
    'كيف أنشر موقعي أو تطبيقي برابط مباشر؟',
    'كيف أحصل على أرباح المبيعات؟',
    'أريد فتح تذكرة متابعة مع الدعم',
  ],
  en: [
    'How do I publish my web or mobile app live?',
    'كيف أثبت التطبيق على الجوال؟',
    'How do creators earn 85% and withdraw payouts?',
  ],
};

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};

export function SupportDrawer({
  isOpen,
  projectName,
  target,
  lang = 'ar',
  pendingQuestion,
  onClearPendingQuestion,
  onClose,
}: SupportDrawerProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'tickets'>('chat');
  const [messages, setMessages] = useState<SupportChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        lang === 'ar'
          ? 'مرحباً بك في خدمة عملاء Forma Studio الذكية! اسألني أي سؤال بالعربية أو الإنجليزية عن تصميم المواقع والتطبيقات، النشر المباشر، الأرباح، أو الدفع وسأرد عليك فوراً.'
          : 'Welcome to Forma Studio AI Support. Ask anything about building web or mobile apps, publishing live links, payments, or submit a support ticket directly.',
      createdAt: new Date().toISOString(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<TicketStatus | 'all'>('all');

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [category, setCategory] = useState<TicketCategory>('technical');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [subject, setSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [ticketSuccess, setTicketSuccess] = useState<string | null>(null);
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  const loadTickets = async () => {
    setTicketsLoading(true);
    try {
      const res = await fetch('/api/tickets');
      const data = (await res.json()) as { tickets?: SupportTicket[] };
      if (res.ok && Array.isArray(data.tickets)) {
        setTickets(data.tickets);
      }
    } catch {
      // Keep existing tickets if fetch fails
    } finally {
      setTicketsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadTickets();
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && pendingQuestion && pendingQuestion.trim()) {
      const q = pendingQuestion.trim();
      onClearPendingQuestion?.();
      setActiveTab('chat');
      void handleSendChat(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pendingQuestion]);

  if (!isOpen) {
    return null;
  }

  const starterQuestions = STARTER_QUESTIONS_BY_LANG[lang];

  const handleSendChat = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    const check = validateSupportMessage(text);
    if (!check.valid) {
      setChatError(check.error ?? 'Enter a message.');
      return;
    }

    setChatError(null);
    const userMsg: SupportChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/support/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          projectName,
          target,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        shouldOfferTicket?: boolean;
        suggestedSubject?: string;
        suggestedCategory?: TicketCategory;
        error?: string;
      };

      if (!res.ok) {
        setChatError(data.error || 'Support assistant is unavailable right now.');
        return;
      }

      const assistantMsg: SupportChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Thanks for reaching out. Let me know if you need a support ticket.',
        createdAt: new Date().toISOString(),
        shouldOfferTicket: data.shouldOfferTicket,
        suggestedSubject: data.suggestedSubject,
        suggestedCategory: data.suggestedCategory,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setChatError('Unable to reach the support server. You can switch to Support Tickets to log a request.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleEscalateToTicket = (msg: SupportChatMessage) => {
    if (msg.suggestedSubject) setSubject(msg.suggestedSubject);
    if (msg.suggestedCategory) setCategory(msg.suggestedCategory);
    setTicketMessage((prev) => prev || msg.text);
    setActiveTab('tickets');
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateTicketInput({
      customerName,
      customerEmail,
      category,
      priority,
      subject,
      message: ticketMessage,
    });
    if (!validation.valid) {
      setTicketError(validation.error ?? 'Check your support ticket details.');
      setTicketSuccess(null);
      return;
    }

    setTicketError(null);
    setTicketSuccess(null);
    setTicketSubmitting(true);

    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerEmail,
          category,
          priority,
          subject,
          message: ticketMessage,
        }),
      });
      const data = (await res.json()) as { ticket?: SupportTicket; error?: string };
      if (!res.ok || !data.ticket) {
        setTicketError(data.error || 'Could not submit support ticket.');
        return;
      }

      setTickets((prev) => [data.ticket!, ...prev]);
      setTicketSuccess(`Ticket ${data.ticket.reference} submitted to server support.`);
      setSubject('');
      setTicketMessage('');
    } catch {
      setTicketError('Network error while submitting ticket.');
    } finally {
      setTicketSubmitting(false);
    }
  };

  const handleStatusChange = async (ticketId: string, nextStatus: TicketStatus) => {
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { ticket?: SupportTicket };
      if (res.ok && data.ticket) {
        setTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? data.ticket! : t)),
        );
      }
    } catch {
      // Ignore transient errors
    }
  };

  const visibleTickets = filterTicketsByStatus(tickets, statusFilter);

  const isAr = lang === 'ar';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-heading"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="support-heading" className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {isAr ? 'خدمة العملاء الذكية' : 'Customer Support'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'ردود فورية بالذكاء الاصطناعي ومتابعة تذاكر الدعم على السيرفر'
                : 'AI support desk and server-backed ticket management'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer support"
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Support workspace tabs"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              aria-pressed={activeTab === 'chat'}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'chat'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isAr ? 'محادثة الـ AI' : 'AI Support Chat'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              aria-pressed={activeTab === 'tickets'}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                activeTab === 'tickets'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isAr ? `تذاكر الدعم (${tickets.length})` : `Support Tickets (${tickets.length})`}
            </button>
          </div>
        </div>

        {activeTab === 'chat' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-white dark:bg-slate-900">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <p dir="auto">{msg.text}</p>
                    {msg.shouldOfferTicket && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => handleEscalateToTicket(msg)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-lg transition-colors"
                        >
                          <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
                          Create Support Ticket
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Support specialist is typing...</span>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex flex-wrap gap-2">
                {starterQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSendChat(q)}
                    disabled={chatLoading}
                    className="px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {chatError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{chatError}</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => {
                    setChatInput(e.target.value);
                    if (chatError) setChatError(null);
                  }}
                  aria-label="Ask customer support"
                  placeholder="Ask a question in English or Arabic..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={chatLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 dark:disabled:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Send
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 bg-white dark:bg-slate-900">
            {/* Submit Ticket Form */}
            <form onSubmit={handleCreateTicket} className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Submit a Support Request
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ticket-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    id="ticket-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Yassin Helal"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ticket-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    id="ticket-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ticket-category" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    id="ticket-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TicketCategory)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="technical">Technical</option>
                    <option value="publishing">Publishing &amp; Web</option>
                    <option value="billing">Billing &amp; Keys</option>
                    <option value="feature">Feature Request</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ticket-priority" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    id="ticket-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ticket-subject" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <input
                  id="ticket-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Summary of your question or issue"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="ticket-message" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Details
                </label>
                <textarea
                  id="ticket-message"
                  rows={4}
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Include steps, browser details, or what you want to build..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none resize-y"
                />
              </div>

              {ticketError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{ticketError}</span>
                </div>
              )}

              {ticketSuccess && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{ticketSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={ticketSubmitting}
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 dark:disabled:bg-blue-900 rounded-lg transition-colors"
              >
                {ticketSubmitting ? 'Submitting Ticket...' : 'Submit Ticket'}
              </button>
            </form>

            {/* Ticket Queue */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Recent Support Tickets
                </h3>
                <select
                  aria-label="Filter tickets by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as TicketStatus | 'all')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              {ticketsLoading ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6">Loading tickets from server...</p>
              ) : visibleTickets.length === 0 ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No tickets match this filter.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {visibleTickets.map((tkt) => (
                    <li
                      key={tkt.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 bg-white dark:bg-slate-950/60 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {tkt.reference} · {tkt.category} · {tkt.priority} · {formatRelativeTime(tkt.updatedAt)}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {tkt.subject}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {tkt.message}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {tkt.customerName} ({tkt.customerEmail})
                        </span>
                        <select
                          aria-label={`Status for ${tkt.reference}`}
                          value={tkt.status}
                          onChange={(e) =>
                            void handleStatusChange(tkt.id, e.target.value as TicketStatus)
                          }
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100"
                        >
                          {(['open', 'in_progress', 'resolved'] as const).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
