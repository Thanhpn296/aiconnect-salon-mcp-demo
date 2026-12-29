import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';

const PORT = Number(process.env.MCP_PORT || 4610);

export const SERVICES = [
  { id: 'gelx-full', name: 'Gel-X Full Set', category: 'extensions', priceUsd: 68, durationMin: 75, description: 'Soft-gel full-coverage extensions with custom shape and gel polish.' },
  { id: 'biab-overlay', name: 'BIAB Builder Gel Overlay', category: 'manicure', priceUsd: 55, durationMin: 60, description: 'Strengthening builder-in-a-bottle overlay for natural nails.' },
  { id: 'chrome-art', name: 'Glazed Chrome / Custom Nail Art (Tier 2)', category: 'art', priceUsd: 25, durationMin: 25, description: 'Add-on pearl chrome, cat-eye, or hand-painted minimalist art.' },
  { id: 'spa-pedi-deluxe', name: 'Deluxe Herbal Spa Pedicure', category: 'pedicure', priceUsd: 62, durationMin: 55, description: 'Warm herbal soak, callus care, hot stone massage, and gel color.' },
  { id: 'classic-gel-mani', name: 'Classic Gel Manicure', category: 'manicure', priceUsd: 38, durationMin: 40, description: 'Cuticle care, shaping, and long-wear LED gel polish.' },
  { id: 'brow-lamination', name: 'Brow Lamination & Tint', category: 'brows', priceUsd: 65, durationMin: 45, description: 'Sculpted brow lift with custom tint and conditioning serum.' },
];

export const SLOTS = [
  { slotId: 'slot-1000-mai', date: '2026-12-30', time: '10:00', technician: 'Mai Nguyen', specialties: ['extensions', 'art', 'manicure'], booked: false },
  { slotId: 'slot-1130-linh', date: '2026-12-30', time: '11:30', technician: 'Linh Tran', specialties: ['pedicure', 'manicure', 'brows'], booked: false },
  { slotId: 'slot-1400-mai', date: '2026-12-30', time: '14:00', technician: 'Mai Nguyen', specialties: ['extensions', 'art', 'manicure'], booked: true },
  { slotId: 'slot-1530-hana', date: '2026-12-30', time: '15:30', technician: 'Hana Le', specialties: ['extensions', 'pedicure', 'manicure', 'art'], booked: false },
  { slotId: 'slot-1100-hana', date: '2026-12-31', time: '11:00', technician: 'Hana Le', specialties: ['extensions', 'pedicure', 'manicure', 'art'], booked: false },
];

const bookings = new Map();

export const TOOL_DEFINITIONS = [
  {
    name: 'search_services',
    title: 'Search Salon Menu',
    description: 'Search available nail & beauty services by keyword, category (extensions, manicure, pedicure, art, brows), or maximum price in USD.',
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional search text such as "gel-x", "pedicure", or "chrome".' },
        category: { type: 'string', enum: ['extensions', 'manicure', 'pedicure', 'art', 'brows'] },
        maxPriceUsd: { type: 'number', description: 'Optional price ceiling in USD.' },
      },
    },
  },
  {
    name: 'check_availability',
    title: 'Check Appointment Slots',
    description: 'Check open technician time slots for a date (YYYY-MM-DD) and optional service category.',
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Date in YYYY-MM-DD format (demo dates: 2026-12-30, 2026-12-31).' },
        category: { type: 'string', enum: ['extensions', 'manicure', 'pedicure', 'art', 'brows'] },
      },
    },
  },
  {
    name: 'estimate_package',
    title: 'Estimate Package Price & Duration',
    description: 'Deterministically calculate exact total USD price, duration in minutes, and automatic 10% combo discount when 2+ services are selected.',
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        serviceIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of service IDs from search_services (e.g. ["gelx-full", "chrome-art"]).',
        },
      },
      required: ['serviceIds'],
    },
  },
  {
    name: 'create_booking_draft',
    title: 'Create Booking Draft (Requires Approval)',
    description: 'Create a provisional appointment reservation after deterministic slot & service validation. Always requires explicit visitor approval.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        customerName: { type: 'string', description: 'Visitor full name.' },
        slotId: { type: 'string', description: 'Open slotId from check_availability.' },
        serviceIds: { type: 'array', items: { type: 'string' }, description: 'One or more valid serviceIds.' },
        notes: { type: 'string', description: 'Optional nail art or allergy notes.' },
      },
      required: ['customerName', 'slotId', 'serviceIds'],
    },
  },
];

export function executeTool(name, args = {}) {
  if (name === 'search_services') {
    const q = String(args.query || '').trim().toLowerCase();
    const cat = args.category ? String(args.category).toLowerCase() : '';
    const maxPrice = typeof args.maxPriceUsd === 'number' ? args.maxPriceUsd : Infinity;
    const matches = SERVICES.filter((s) => {
      if (cat && s.category !== cat) return false;
      if (s.priceUsd > maxPrice) return false;
      if (q && !`${s.name} ${s.description} ${s.category} ${s.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return {
      isError: false,
      content: [{ type: 'text', text: JSON.stringify({ count: matches.length, services: matches }, null, 2) }],
    };
  }

  if (name === 'check_availability') {
    const date = args.date ? String(args.date) : '';
    const cat = args.category ? String(args.category).toLowerCase() : '';
    const open = SLOTS.filter((slot) => {
      if (slot.booked) return false;
      if (date && slot.date !== date) return false;
      if (cat && !slot.specialties.includes(cat)) return false;
      return true;
    });
    return {
      isError: false,
      content: [{ type: 'text', text: JSON.stringify({ openCount: open.length, openSlots: open }, null, 2) }],
    };
  }

  if (name === 'estimate_package') {
    const ids = Array.isArray(args.serviceIds) ? args.serviceIds : [];
    const found = ids.map((id) => SERVICES.find((s) => s.id === id)).filter(Boolean);
    const unknown = ids.filter((id) => !SERVICES.some((s) => s.id === id));
    if (unknown.length > 0 || found.length === 0) {
      return {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify({ error: 'INVALID_SERVICE_IDS', unknown, validIds: SERVICES.map((s) => s.id) }) }],
      };
    }
    const subtotalUsd = found.reduce((sum, s) => sum + s.priceUsd, 0);
    const totalDurationMin = found.reduce((sum, s) => sum + s.durationMin, 0);
    const discountRate = found.length >= 2 ? 0.1 : 0;
    const discountUsd = Number((subtotalUsd * discountRate).toFixed(2));
    const finalUsd = Number((subtotalUsd - discountUsd).toFixed(2));
    return {
      isError: false,
      content: [{
        type: 'text',
        text: JSON.stringify({
          items: found.map((s) => ({ id: s.id, name: s.name, priceUsd: s.priceUsd, durationMin: s.durationMin })),
          subtotalUsd,
          comboDiscountPercent: discountRate * 100,
          discountUsd,
          finalUsd,
          totalDurationMin,
        }, null, 2),
      }],
    };
  }

  if (name === 'create_booking_draft') {
    const customerName = String(args.customerName || '').trim();
    const slotId = String(args.slotId || '').trim();
    const serviceIds = Array.isArray(args.serviceIds) ? args.serviceIds : [];

    // Deterministic guardrails: never allow invalid names, booked slots, or unknown service IDs.
    if (customerName.length < 2) {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: 'GUARDRAIL_INVALID_NAME', message: 'Customer name must be at least 2 characters.' }) }] };
    }
    const slot = SLOTS.find((s) => s.slotId === slotId);
    if (!slot) {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: 'GUARDRAIL_SLOT_NOT_FOUND', slotId }) }] };
    }
    if (slot.booked) {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: 'GUARDRAIL_DOUBLE_BOOKING_BLOCKED', message: `Slot ${slotId} is already booked.` }) }] };
    }
    const validServices = serviceIds.map((id) => SERVICES.find((s) => s.id === id)).filter(Boolean);
    if (validServices.length === 0 || validServices.length !== serviceIds.length) {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: 'GUARDRAIL_INVALID_SERVICE_IDS', serviceIds }) }] };
    }

    const bookingId = `BK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const subtotalUsd = validServices.reduce((sum, s) => sum + s.priceUsd, 0);
    const finalUsd = validServices.length >= 2 ? Number((subtotalUsd * 0.9).toFixed(2)) : subtotalUsd;
    const record = {
      bookingId,
      status: 'DRAFT_CONFIRMED',
      customerName,
      date: slot.date,
      time: slot.time,
      technician: slot.technician,
      services: validServices.map((s) => s.name),
      estimatedTotalUsd: finalUsd,
      notes: String(args.notes || ''),
      createdAt: new Date().toISOString(),
    };
    bookings.set(bookingId, record);

    return {
      isError: false,
      content: [{ type: 'text', text: JSON.stringify(record, null, 2) }],
    };
  }

  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ error: 'UNKNOWN_TOOL', name }) }],
  };
}

export function createApp() {
  const app = express();
  app.use(cors({
    origin: true,
    exposedHeaders: ['Mcp-Session-Id'],
  }));
  app.use(express.json());

  // MCP Discovery Server Card (aligned with @tensorpass/aiconnect mcpDiscovery)
  app.get('/.well-known/mcp/server-card.json', (_req, res) => {
    res.json({
      serverInfo: {
        name: 'salon-ops-mcp',
        version: '1.0.0',
        title: 'Lumina Nails & Spa — Salon Ops MCP',
      },
      transport: {
        type: 'streamable-http',
        endpoint: '/mcp',
      },
      capabilities: { tools: {} },
    });
  });

  app.get('/api/menu', (_req, res) => {
    res.json({ services: SERVICES, slots: SLOTS, bookingsCount: bookings.size });
  });

  // Streamable HTTP MCP JSON-RPC 2.0 endpoint
  app.post('/mcp', (req, res) => {
    const body = req.body;
    const sessionId = req.header('Mcp-Session-Id') || crypto.randomUUID();
    res.setHeader('Mcp-Session-Id', sessionId);

    if (!body || body.jsonrpc !== '2.0') {
      return res.status(400).json({
        jsonrpc: '2.0',
        id: body?.id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
      });
    }

    const { id, method, params } = body;

    if (method === 'notifications/initialized') {
      return res.status(202).end();
    }

    if (method === 'initialize') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'salon-ops-mcp', version: '1.0.0' },
        },
      });
    }

    if (method === 'tools/list') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: { tools: TOOL_DEFINITIONS },
      });
    }

    if (method === 'tools/call') {
      const result = executeTool(params?.name, params?.arguments);
      return res.json({
        jsonrpc: '2.0',
        id,
        result,
      });
    }

    return res.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  const app = createApp();
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`[salon-ops-mcp] Streamable HTTP MCP running at http://127.0.0.1:${PORT}/mcp`);
  });
}
