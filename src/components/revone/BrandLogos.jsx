// Real brand logos (white versions for colored backgrounds)
// Each logo uses the official brand color as the button background

export function GmailLogo({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M2 6.5v11c0 .55.45 1 1 1h2v-8L12 14l7-4.5V18.5h2c.55 0 1-.45 1-1v-11c0-1.28-1.46-2.03-2.5-1.28L12 9 4.5 5.22C3.46 4.47 2 5.22 2 6.5z"
        fill="white"
      />
    </svg>
  );
}

export function OutlookLogo({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="6" width="18" height="13" rx="1" fill="white" />
      <path d="M3 6l9 6 9-6" stroke="#0078D4" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <circle cx="12" cy="12.5" r="3" fill="none" stroke="#0078D4" strokeWidth="1.5" />
    </svg>
  );
}

export function WhatsAppLogo({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M12 2C6.5 2 2 6.5 2 12c0 1.9.5 3.7 1.5 5.3L2 22l4.8-1.5C8.3 21.5 10.1 22 12 22c5.5 0 10-4.5 10-10S17.5 2 12 2zm5.3 14.1c-.2.6-1.3 1.1-1.8 1.2-.5.1-1.1.1-1.7-.1-.4-.1-.9-.3-1.5-.6-2.7-1.2-4.5-3.9-4.6-4.1-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 .9-2.2.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5.2.5.6 1.6.6 1.7.1.1.1.3 0 .4-.1.2-.2.3-.3.4-.2.2-.3.3-.4.5-.1.1-.3.3-.1.5.2.3.8 1.3 1.7 2 1.2 1 2.1 1.3 2.4 1.4.3.1.4.1.6-.1.2-.2.7-.8.9-1.1.2-.3.4-.2.6-.1.3.1 1.7.8 2 .9.3.2.5.2.5.4.1.1.1.5-.1 1.1z"
        fill="white"
      />
    </svg>
  );
}

export function TelegramLogo({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M17.5 8.2l-1.6 8c-.1.5-.4.6-.9.3l-2.4-1.8-1.2 1.1c-.1.2-.3.3-.5.3l.2-2.5 4.5-4c.2-.2-.1-.2-.3-.1L8.3 12l-2.5-.8c-.5-.2-.5-.5.1-.7l9.7-3.7c.4-.2.8.1.7.6z"
        fill="white"
      />
    </svg>
  );
}