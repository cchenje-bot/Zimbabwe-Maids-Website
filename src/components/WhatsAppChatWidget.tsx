import {useState} from 'react';
import {MessageCircle, Send, X} from 'lucide-react';
import {buildWhatsAppUrl, ZMC_CONTACT, ZMC_IMAGES} from '../lib/constants';
import type {AppRoute} from './Navbar';

interface WhatsAppLine {
  id: 'primary' | 'secondary';
  label: string;
  localNumber: string;
  displayNumber: string;
  waNumber: string;
  role: string;
}

const WHATSAPP_LINES: WhatsAppLine[] = [
  {
    id: 'primary',
    label: 'Line 1 · Placements',
    localNumber: ZMC_CONTACT.phoneLocal,
    displayNumber: ZMC_CONTACT.phone,
    waNumber: ZMC_CONTACT.whatsappPrimary,
    role: 'Hiring, enquiries & placements',
  },
  {
    id: 'secondary',
    label: 'Line 2 · Support Desk',
    localNumber: ZMC_CONTACT.whatsappSecondaryLocal,
    displayNumber: ZMC_CONTACT.whatsappSecondaryDisplay,
    waNumber: ZMC_CONTACT.whatsappSecondary,
    role: 'Fast help, payments & verification',
  },
];

const HELP_TOPICS = [
  {
    id: 'general',
    label: 'General Help',
    message: 'Hello Zimbabwe Maids Centre, I need assistance with your services.',
  },
  {
    id: 'hire',
    label: 'Hire a Worker',
    message:
      'Hello Zimbabwe Maids Centre, I would like to hire a screened domestic worker. Please assist me with available profiles and the $20 viewing fee (deducted from 30%).',
  },
  {
    id: 'worker',
    label: 'Job Seeker Help',
    message:
      'Hello Zimbabwe Maids Centre, I am a domestic worker seeking assistance with my profile, $5 admin fee, or job applications.',
  },
  {
    id: 'payment',
    label: 'Fees & Payments',
    message:
      'Hello Zimbabwe Maids Centre, I have a question regarding EcoCash/InnBucks payments, placement fees, or a receipt confirmation.',
  },
] as const;

const ROUTE_DEFAULT_TOPIC: Partial<Record<AppRoute, (typeof HELP_TOPICS)[number]['id']>> = {
  workers: 'hire',
  'post-job': 'hire',
  jobs: 'worker',
  dashboard: 'payment',
};

function WhatsAppLineButtons({
  message,
  size = 'md',
}: {
  message: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {WHATSAPP_LINES.map((line) => (
        <a
          key={line.id}
          href={buildWhatsAppUrl(line.waNumber, message)}
          target="_blank"
          rel="noopener noreferrer"
          className={`group flex items-center justify-between gap-2 rounded-lg transition-colors ${
            line.id === 'primary'
              ? 'bg-zmc-green text-white hover:bg-zmc-green-hover'
              : 'border border-zmc-green bg-zmc-surface text-zmc-green hover:bg-zmc-green hover:text-white'
          } ${size === 'sm' ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm'}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <MessageCircle className={size === 'sm' ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} aria-hidden="true" />
            <span className="min-w-0 text-left">
              <span className="block font-semibold tabular-nums leading-tight">
                {line.localNumber}
              </span>
              <span
                className={`block truncate text-[10px] leading-tight ${
                  line.id === 'primary'
                    ? 'text-white/85'
                    : 'text-zmc-ink-muted group-hover:text-white/85'
                }`}
              >
                {line.label}
              </span>
            </span>
          </span>
          <Send className={size === 'sm' ? 'h-3 w-3 shrink-0 opacity-80' : 'h-3.5 w-3.5 shrink-0 opacity-80'} aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}

interface WhatsAppProfileWidgetProps {
  employeeCode: string;
  displayName: string;
  category: string;
  city: string;
  variant?: 'compact' | 'panel';
}

export function WhatsAppProfileWidget({
  employeeCode,
  displayName,
  category,
  city,
  variant = 'compact',
}: WhatsAppProfileWidgetProps) {
  const defaultMsg = `Hello Zimbabwe Maids Centre, I would like to enquire about ${displayName} (${employeeCode} – ${category} in ${city}).`;
  const [customMsg, setCustomMsg] = useState(defaultMsg);

  const presets = [
    {
      label: 'Check availability',
      text: `Hello Zimbabwe Maids Centre, is ${displayName} (${employeeCode} – ${category} in ${city}) currently available for placement?`,
    },
    {
      label: 'Book interview',
      text: `Hello Zimbabwe Maids Centre, I would like to arrange an interview with ${displayName} (${employeeCode} – ${category} in ${city}).`,
    },
    {
      label: 'Fees & hiring',
      text: `Hello Zimbabwe Maids Centre, please confirm the hiring process and fees for ${displayName} (${employeeCode}).`,
    },
  ];

  if (variant === 'compact') {
    return (
      <div
        className="mt-2 pt-2 border-t border-zmc-line"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-zmc-ink-muted">
          <MessageCircle className="h-3 w-3 text-zmc-green" aria-hidden="true" />
          <span>Instant WhatsApp Enquiry</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {WHATSAPP_LINES.map((line) => (
            <a
              key={line.id}
              href={buildWhatsAppUrl(line.waNumber, defaultMsg)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`WhatsApp ${line.localNumber} about ${displayName}`}
              className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold tabular-nums transition-colors ${
                line.id === 'primary'
                  ? 'bg-zmc-green text-white hover:bg-zmc-green-hover'
                  : 'border border-zmc-green/60 bg-zmc-surface text-zmc-green hover:bg-zmc-green hover:text-white'
              }`}
            >
              <MessageCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{line.localNumber}</span>
            </a>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-zmc-green/30 bg-zmc-green-soft p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-zmc-ink">
            <MessageCircle className="h-4 w-4 text-zmc-green" aria-hidden="true" />
            WhatsApp Instant Chat — ZMC Desk
          </h3>
          <p className="mt-0.5 text-xs text-zmc-ink-secondary">
            Enquire immediately about <strong className="text-zmc-ink">{displayName}</strong>{' '}
            ({employeeCode}) with our team on either official line.
          </p>
        </div>
        <span className="text-[11px] font-medium text-zmc-ink-muted">{ZMC_CONTACT.hours}</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setCustomMsg(preset.text)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              customMsg === preset.text
                ? 'border-zmc-green bg-zmc-green text-white'
                : 'border-zmc-line bg-zmc-surface text-zmc-ink-secondary hover:border-zmc-green hover:text-zmc-green'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <textarea
        rows={2}
        value={customMsg}
        onChange={(e) => setCustomMsg(e.target.value)}
        aria-label="Message for ZMC WhatsApp desk"
        className="mt-3 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-xs text-zmc-ink focus:border-zmc-green focus:outline-none"
      />

      <div className="mt-3">
        <WhatsAppLineButtons message={customMsg.trim() || defaultMsg} size="sm" />
      </div>
    </div>
  );
}

interface WhatsAppHelpDeskWidgetProps {
  note?: string;
  compact?: boolean;
}

export function WhatsAppHelpDeskWidget({note, compact = false}: WhatsAppHelpDeskWidgetProps) {
  const [selectedTopic, setSelectedTopic] = useState<(typeof HELP_TOPICS)[number]['id']>('general');
  const [message, setMessage] = useState<string>(HELP_TOPICS[0].message);

  const handleTopicClick = (topic: (typeof HELP_TOPICS)[number]) => {
    setSelectedTopic(topic.id);
    setMessage(topic.message);
  };

  return (
    <div
      className={`rounded-xl border border-zmc-green/30 bg-zmc-green-soft ${
        compact ? 'p-5' : 'flex h-full flex-col justify-between p-6'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            className={`flex items-center gap-2 font-display font-bold text-zmc-ink ${
              compact ? 'text-lg' : 'text-xl'
            }`}
          >
            <MessageCircle className="h-5 w-5 text-zmc-green" aria-hidden="true" />
            WhatsApp Instant Help Desk
          </h2>
          <span className="text-[11px] font-medium text-zmc-green">{ZMC_CONTACT.hours}</span>
        </div>
        <p className="mt-1.5 text-sm text-zmc-ink-secondary leading-relaxed">
          {note ||
            'Choose a topic or type your question below and start a direct WhatsApp chat with either of our official support numbers.'}
        </p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {HELP_TOPICS.map((topic) => (
            <button
              key={topic.id}
              type="button"
              onClick={() => handleTopicClick(topic)}
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                selectedTopic === topic.id
                  ? 'border-zmc-green bg-zmc-green text-white'
                  : 'border-zmc-line bg-zmc-surface text-zmc-ink-secondary hover:border-zmc-green hover:text-zmc-green'
              }`}
            >
              {topic.label}
            </button>
          ))}
        </div>

        <textarea
          rows={compact ? 2 : 3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Type your message for our WhatsApp Help Desk..."
          aria-label="Message for Zimbabwe Maids Centre WhatsApp Help Desk"
          className="mt-3 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink focus:border-zmc-green focus:outline-none"
        />
      </div>

      <div className="mt-4">
        <WhatsAppLineButtons
          message={message.trim() || HELP_TOPICS[0].message}
          size={compact ? 'sm' : 'md'}
        />
      </div>
    </div>
  );
}

export function WhatsAppFloatingWidget({route}: {route: AppRoute}) {
  const [open, setOpen] = useState(false);
  const initialTopicId = ROUTE_DEFAULT_TOPIC[route] || 'general';
  const [topicId, setTopicId] = useState<(typeof HELP_TOPICS)[number]['id']>(initialTopicId);
  const [message, setMessage] = useState<string>(
    () => HELP_TOPICS.find((t) => t.id === initialTopicId)?.message || HELP_TOPICS[0].message,
  );

  const handleToggle = () => {
    if (!open) {
      const nextId = ROUTE_DEFAULT_TOPIC[route] || topicId;
      const found = HELP_TOPICS.find((t) => t.id === nextId);
      if (found && route !== 'home') {
        setTopicId(found.id);
        setMessage(found.message);
      }
    }
    setOpen((prev) => !prev);
  };

  return (
    <div
      className={`fixed right-4 z-40 flex flex-col items-end ${
        route === 'home' ? 'bottom-20 md:bottom-6 md:right-6' : 'bottom-5 md:bottom-6 md:right-6'
      }`}
    >
      {open && (
        <div
          role="dialog"
          aria-label="ZMC WhatsApp Instant Help Desk"
          className="mb-3 w-[calc(100vw-2rem)] max-w-[340px] overflow-hidden rounded-2xl border border-zmc-line bg-zmc-surface shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 bg-zmc-green px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                <img
                  src={ZMC_IMAGES.logo}
                  alt="Zimbabwe Maids Centre"
                  className="h-full w-full rounded-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-bold leading-tight">
                  ZMC WhatsApp Desk
                </div>
                <div className="truncate text-[11px] text-white/85">
                  Instant chat · {ZMC_CONTACT.hours}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp chat widget"
              className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="space-y-3 p-4">
            <p className="rounded-lg border border-zmc-line bg-zmc-canvas p-2.5 text-xs text-zmc-ink-secondary leading-relaxed">
              Need quick help hiring, applying, or confirming a payment? Pick a topic and chat
              directly with either of our WhatsApp numbers.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {HELP_TOPICS.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    setTopicId(topic.id);
                    setMessage(topic.message);
                  }}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    topicId === topic.id
                      ? 'border-zmc-green bg-zmc-green text-white'
                      : 'border-zmc-line bg-zmc-surface text-zmc-ink-secondary hover:border-zmc-green hover:text-zmc-green'
                  }`}
                >
                  {topic.label}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your message..."
              aria-label="Quick WhatsApp message"
              className="w-full rounded-lg border border-zmc-line bg-zmc-canvas px-3 py-2 text-xs text-zmc-ink focus:border-zmc-green focus:outline-none"
            />

            <div className="space-y-2">
              {WHATSAPP_LINES.map((line) => (
                <a
                  key={line.id}
                  href={buildWhatsAppUrl(line.waNumber, message.trim() || HELP_TOPICS[0].message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 transition-colors ${
                    line.id === 'primary'
                      ? 'bg-zmc-green text-white hover:bg-zmc-green-hover'
                      : 'border border-zmc-green bg-zmc-surface text-zmc-green hover:bg-zmc-green hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 text-left">
                      <span className="block text-sm font-bold tabular-nums leading-tight">
                        {line.localNumber}
                      </span>
                      <span
                        className={`block truncate text-[10px] ${
                          line.id === 'primary' ? 'text-white/85' : 'text-zmc-ink-muted'
                        }`}
                      >
                        {line.role}
                      </span>
                    </span>
                  </span>
                  <Send className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-label={open ? 'Close WhatsApp instant chat' : 'Open WhatsApp instant chat'}
        className="flex items-center gap-2 rounded-full bg-zmc-green px-4 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-zmc-green-hover cursor-pointer"
      >
        {open ? (
          <X className="h-5 w-5" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">{open ? 'Close Chat' : 'WhatsApp Chat'}</span>
      </button>
    </div>
  );
}
