# AI Connect + MCP Salon Ops Demo (Zero-API-Bill BYOAI)

A working reference implementation built with **`@tensorpass/aiconnect@0.1.30`** and **`@tensorpass/aiconnect-react@0.1.30`** demonstrating how thousands of US SMB service websites (such as nail salons and spas) can ship an interactive AI booking & pricing concierge with **$0 site-side LLM inference cost**, **explicit visitor approval on write actions**, and **deterministic server-side MCP guardrails**.

## Why I Built This
In my production work automating marketing and operations for 3,000+ US nail salons (Masternail & Fastboy Social), embedding an AI assistant on every SMB website normally fails on two fronts:
1. **Unpredictable per-visitor LLM bills** and key-management risk across thousands of small businesses.
2. **Silent write-action risk** (an LLM hallucinating a discount or double-booking an occupied slot).

**TensorPass AI Connect** solves #1 by letting each visitor bring their own AI account (ChatGPT, Claude, Gemini, or TensorPass), while pairing **`ApprovalPolicy`** with a **Streamable HTTP MCP server** solves #2 cleanly.

## Architecture

```text
Browser (React 19 + @tensorpass/aiconnect-react)
  ├── AiConnectProvider + ConnectButton (BYOAI visitor connection)
  ├── AiSearch (instant answering search bar over MCP)
  └── AiChatInline (conversational booking concierge)
        ├── Read-only tools (auto-run):
        │     • search_services
        │     • check_availability
        │     • estimate_package (deterministic 10% combo math)
        └── Write tool (explicit visitor approval via ApprovalPolicy):
              • create_booking_draft (effect: 'ask')
                    │
                    ▼  JSON-RPC 2.0 Streamable HTTP (/mcp)
Node.js / Express MCP Server (server/mcp-server.mjs)
  ├── /.well-known/mcp/server-card.json (MCP discovery card)
  └── Deterministic guardrails:
        • Rejects double-booked slots (GUARDRAIL_DOUBLE_BOOKING_BLOCKED)
        • Rejects invalid service IDs (GUARDRAIL_INVALID_SERVICE_IDS)
        • Calculates exact USD totals & combo discounts server-side
```

## Quick Start

```bash
npm install

# 1. Run automated end-to-end tests using @tensorpass/aiconnect McpToolSource
npm run test:mcp

# 2. Start the Streamable HTTP MCP server (port 4610)
npm run dev:mcp

# 3. In another terminal, start the React 19 + Vite app (port 5173)
npm run dev:web
```

Optional: add a public TensorPass site key in `.env.local`:
```env
VITE_TENSORPASS_SITE_KEY=tpk_your_public_site_key
```

## Verification
- `npm run test:mcp` boots the live MCP server, connects through **`McpToolSource`** from `@tensorpass/aiconnect`, lists all 4 tools, verifies deterministic pricing math, verifies that double-booking is rejected by the server guardrail, and confirms valid booking draft creation.
- `npm run build` runs strict TypeScript type-checking (`tsc --noEmit`) + production Vite bundling.

---
Built by **Nhat Thanh Pham** · Portfolio: [thanhmkt.cloud/whoisme2/#work](https://thanhmkt.cloud/whoisme2/#work) · GitHub: [@Thanhpn296](https://github.com/Thanhpn296)
