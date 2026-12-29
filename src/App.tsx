import { useEffect, useMemo, useState } from 'react';
import { AiConnect, type ApprovalPolicy } from '@tensorpass/aiconnect';
import {
  AiChatInline,
  AiConnectProvider,
  AiSearch,
  ConnectButton,
} from '@tensorpass/aiconnect-react';

interface SalonService {
  id: string;
  name: string;
  category: string;
  priceUsd: number;
  durationMin: number;
  description: string;
}

const SYSTEM_PROMPT = [
  'You are the AI booking & menu concierge for Lumina Nails & Spa (a US SMB salon demo).',
  'Always call the MCP tools for real pricing, availability, and package discounts — never guess prices or open slots.',
  'When a visitor wants to reserve an appointment, confirm the exact serviceIds and open slotId first, then call create_booking_draft.',
  'Keep answers concise, friendly, and grounded strictly in tool outputs.',
].join(' ');

const TOOL_LABELS: Record<string, string> = {
  search_services: 'Searching salon menu',
  check_availability: 'Checking open technician slots',
  estimate_package: 'Calculating package price & discount',
  create_booking_draft: 'Drafting appointment reservation',
};

const APPROVAL_POLICY: ApprovalPolicy = {
  mode: 'auto',
  rules: [
    { tool: 'create_booking_draft', effect: 'ask' },
  ],
};

const SUGGESTIONS = [
  'How much is a Gel-X Full Set + Chrome Nail Art with the combo discount?',
  'Which technician is free on 2026-12-30 for a Deluxe Herbal Spa Pedicure?',
  'Draft a booking for Alice Chen on 2026-12-30 at 10:00 for gelx-full + chrome-art.',
];

const MCP_ENDPOINT = `${window.location.origin}/mcp`;

export function App() {
  const siteKey = (import.meta.env.VITE_TENSORPASS_SITE_KEY as string | undefined) || undefined;
  const client = useMemo(() => new AiConnect(siteKey ? { siteKey } : undefined), [siteKey]);
  const [services, setServices] = useState<SalonService[]>([]);
  const [mcpOnline, setMcpOnline] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/menu')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('offline'))))
      .then((data) => {
        setServices(data.services || []);
        setMcpOnline(true);
      })
      .catch(() => setMcpOnline(false));
  }, []);

  return (
    <AiConnectProvider client={client}>
      <div className="page">
        <header className="topbar">
          <div className="brand">
            <h1>Lumina Nails &amp; Spa — AI Connect + MCP Demo</h1>
            <p>
              Zero-API-bill SMB booking concierge powered by <code>@tensorpass/aiconnect</code> (BYOAI)
              + a Streamable HTTP MCP server with deterministic guardrails.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="badge">
              {mcpOnline === true ? 'MCP Server Online' : mcpOnline === false ? 'Start npm run dev:mcp' : 'Checking MCP...'}
            </span>
            <ConnectButton />
          </div>
        </header>

        <section className="search-strip">
          <h2>Instant Answering Search Bar (AiSearch + MCP)</h2>
          <AiSearch
            system={SYSTEM_PROMPT}
            mcp={MCP_ENDPOINT}
            placeholder="Ask about Gel-X prices, 10% combo discounts, or open slots on 2026-12-30..."
            toolLabels={TOOL_LABELS}
            approval={APPROVAL_POLICY}
          />
        </section>

        <main className="grid">
          <section className="card chat-box">
            <h2>Conversational Salon Concierge (AiChatInline)</h2>
            <AiChatInline
              system={SYSTEM_PROMPT}
              mcp={MCP_ENDPOINT}
              title="Lumina AI Concierge"
              intro="Connect your own AI account (ChatGPT, Claude, Gemini, or TensorPass) to check live pricing, calculate combo discounts, or draft a booking with explicit approval."
              placeholder="Ask anything about services, pricing, or open appointment slots..."
              suggestions={SUGGESTIONS}
              toolLabels={TOOL_LABELS}
              approval={APPROVAL_POLICY}
            />
          </section>

          <aside style={{ display: 'grid', gap: 18 }}>
            <section className="card">
              <h2>Safety &amp; Approval Architecture</h2>
              <ul className="guardrail-list">
                <li><strong>Zero site-side LLM bill:</strong> Visitors run prompts on their own AI account via TensorPass AI Connect.</li>
                <li><strong>Read-only tools auto-run:</strong> <code>search_services</code>, <code>check_availability</code>, and <code>estimate_package</code> execute seamlessly.</li>
                <li><strong>Explicit approval on writes:</strong> <code>create_booking_draft</code> triggers AI Connect&apos;s visitor approval card (<code>effect: &apos;ask&apos;</code>).</li>
                <li><strong>Deterministic server guardrails:</strong> Blocks double-booked slots, unknown service IDs, and hallucinated discount math.</li>
              </ul>
            </section>

            <section className="card">
              <h2>Live MCP Service Catalog ({services.length})</h2>
              <div className="service-list">
                {services.map((s) => (
                  <div key={s.id} className="service-item">
                    <div>
                      <strong>{s.name}</strong>
                      <small>{s.description} · {s.durationMin} min · <code>{s.id}</code></small>
                    </div>
                    <span className="price">${s.priceUsd}</span>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </main>

        <p className="footer-note">
          Built by Nhat Thanh Pham using <code>@tensorpass/aiconnect@0.1.30</code> &amp; <code>@tensorpass/aiconnect-react@0.1.30</code>.
        </p>
      </div>
    </AiConnectProvider>
  );
}
