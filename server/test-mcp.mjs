import assert from 'node:assert/strict';
import { createApp } from './mcp-server.mjs';
import { McpToolSource } from '@tensorpass/aiconnect';

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});

const { port } = server.address();
const mcpUrl = `http://127.0.0.1:${port}/mcp`;

try {
  // 1. Verify MCP Discovery card
  const cardRes = await fetch(`http://127.0.0.1:${port}/.well-known/mcp/server-card.json`);
  assert.equal(cardRes.status, 200);
  const card = await cardRes.json();
  assert.equal(card.serverInfo.name, 'salon-ops-mcp');

  // 2. Verify live integration with @tensorpass/aiconnect McpToolSource!
  const source = new McpToolSource(mcpUrl, 'salon-ops-test-client');
  const tools = await source.listTools();
  assert.equal(tools.length, 4, 'Expected 4 MCP tools');
  const toolNames = tools.map((t) => t.name).sort();
  assert.deepEqual(toolNames, [
    'check_availability',
    'create_booking_draft',
    'estimate_package',
    'search_services',
  ]);

  // 3. Test read-only tool: search_services
  const searchOut = await source.callTool('search_services', { category: 'extensions' });
  const parsedSearch = JSON.parse(typeof searchOut === 'string' ? searchOut : searchOut[0].text);
  assert.equal(parsedSearch.count, 1);
  assert.equal(parsedSearch.services[0].id, 'gelx-full');

  // 4. Test deterministic pricing tool: estimate_package (2 services -> 10% combo discount)
  const estOut = await source.callTool('estimate_package', { serviceIds: ['gelx-full', 'chrome-art'] });
  const parsedEst = JSON.parse(typeof estOut === 'string' ? estOut : estOut[0].text);
  assert.equal(parsedEst.subtotalUsd, 93);
  assert.equal(parsedEst.comboDiscountPercent, 10);
  assert.equal(parsedEst.finalUsd, 83.7);
  assert.equal(parsedEst.totalDurationMin, 100);

  // 5. Test deterministic guardrail: reject double-booking on already-booked slot
  let blockedDoubleBooking = false;
  try {
    const res = await source.callTool('create_booking_draft', {
      customerName: 'Alice Chen',
      slotId: 'slot-1400-mai',
      serviceIds: ['gelx-full'],
    });
    const text = typeof res === 'string' ? res : JSON.stringify(res);
    if (text.includes('GUARDRAIL_DOUBLE_BOOKING_BLOCKED')) blockedDoubleBooking = true;
  } catch (err) {
    if (String(err.message || err).includes('GUARDRAIL_DOUBLE_BOOKING_BLOCKED')) blockedDoubleBooking = true;
  }
  assert.equal(blockedDoubleBooking, true, 'Double booking must be rejected by server guardrail');

  // 6. Test valid booking draft creation on open slot
  const bookOut = await source.callTool('create_booking_draft', {
    customerName: 'Alice Chen',
    slotId: 'slot-1000-mai',
    serviceIds: ['gelx-full', 'chrome-art'],
    notes: 'Almond shape, pearl chrome finish',
  });
  const parsedBook = JSON.parse(typeof bookOut === 'string' ? bookOut : bookOut[0].text);
  assert.equal(parsedBook.status, 'DRAFT_CONFIRMED');
  assert.equal(parsedBook.estimatedTotalUsd, 83.7);
  assert.equal(parsedBook.technician, 'Mai Nguyen');

  console.log('ALL 6 MCP + @tensorpass/aiconnect McpToolSource + GUARDRAIL TESTS PASSED!');
} finally {
  server.close();
}
