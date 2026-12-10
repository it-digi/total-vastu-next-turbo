// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from '../../test-utils/supabase';
import { isEditable, stageOf, STATUS_LABEL } from '../tasks';

const mockServer = vi.fn();
const mockAdmin = vi.fn();
vi.mock('../supabase/server', () => ({ createClient: (...a: unknown[]) => mockServer(...a) }));
vi.mock('../supabase/admin', () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }));

import { getTask, listTasks } from '../queries/tasks';

const ID = '00000000-0000-4000-8000-000000000001';
beforeEach(() => {
  vi.clearAllMocks();
  for (const l of ['error', 'warn', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined);
});

describe('task helpers', () => {
  it('stage: unassigned is available, delivered is done, everything else is being prepared', () => {
    expect(stageOf('paid', false)).toBe('available');
    expect(stageOf('delivered', false)).toBe('available');
    expect(stageOf('data_verification', true)).toBe('preparing');
    expect(stageOf('delivered', true)).toBe('done');
  });
  it('only verification and preparation are editable', () => {
    expect(['paid', 'data_verification', 'report_preparation', 'delivered'].map((s) => isEditable(s as never))).toEqual([false, true, true, false]);
    expect(STATUS_LABEL.paid).toBe('Ready to start');
  });
});

describe('listTasks', () => {
  const row = (over: object = {}) => ({ order_id: ID, order_number: 'VST-1', status: 'paid', mine: false, property_name: 'Villa', property_type: 'residential', address: 'Malviya Nagar', city: 'Jaipur', state: 'Rajasthan', client_name: 'Anil', expected_delivery_at: null, floor_count: 2, ...over });
  it('maps the queue, joining the address parts that exist', async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { generator_tasks: { data: [row(), row({ address: null, state: null })] } } }));
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { orders: { data: [{ id: ID, profiles: { client_id: 1001 } }] } } }));
    const tasks = await listTasks();
    expect(tasks[0]!.clientId).toBe(1001);
    expect(tasks[0]).toMatchObject({ id: ID, orderNumber: 'VST-1', address: 'Malviya Nagar, Jaipur, Rajasthan', client: 'Anil', floorCount: 2 });
    expect(tasks[1]!.address).toBe('Jaipur');
  });
  it('no rows is an empty queue; a failure is reported, not hidden', async () => {
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { generator_tasks: { data: null } } }));
    expect(await listTasks()).toEqual([]);
    mockServer.mockResolvedValue(fakeSupabase({ rpc: { generator_tasks: { error: { message: 'x' } } } }));
    await expect(listTasks()).rejects.toThrow('Could not load your tasks.');
  });
});

describe('getTask', () => {
  const order = (over: object = {}) => ({
    id: ID, order_number: 'VST-1', status: 'data_verification', user_id: 'cust', expected_delivery_at: '2026-03-05T10:00:00Z',
    compass_center_deg: 56, compass_center_cardinal: 'NE', compass_entrance_deg: 180, compass_entrance_cardinal: 'S', compass_last_wall_deg: null, compass_last_wall_cardinal: null,
    properties: { name: 'Villa', property_type: 'residential', address_line: 'Malviya Nagar', city: 'Jaipur', state: 'Rajasthan', latitude: 26.9, longitude: 75.8 }, ...over,
  });
  const file = (id: string, kind: string, over: object = {}) => ({ id, kind, file_name: `${id}.png`, mime_type: 'image/png', storage_path: `p/${id}`, created_at: id, ...over });
  const setup = (tables: Record<string, unknown>, signed: string | null = 'https://signed.test/x') => {
    const server = fakeSupabase({ tables: tables as never, signed });
    mockServer.mockResolvedValue(server);
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: { full_name: ' Anil Verma ', phone: '919876543210' } } } }));
    return server;
  };

  it('is null for a malformed id without any lookup', async () => {
    expect(await getTask('nope', 'g1')).toBeNull();
    expect(mockServer).not.toHaveBeenCalled();
  });
  it('is null when the order is not assigned to this generator, or has vanished', async () => {
    setup({ order_assignments: { data: null } });
    expect(await getTask(ID, 'g1')).toBeNull();
    setup({ order_assignments: { data: { order_id: ID } }, orders: { data: null } });
    expect(await getTask(ID, 'g1')).toBeNull();
  });
  it('builds the workspace: floors with saved geometry, legacy photos, compass readings and the client name', async () => {
    setup({
      order_assignments: { data: { order_id: ID } },
      orders: { data: order() },
      order_files: { data: [file('f1', 'floor_plan'), file('f2', 'floor_plan'), file('ph', 'compass_center'), file('x', 'weird_kind')] },
      report_workspaces: { data: [{ floor_key: 'f2', page: 3, geometry: { plot: [1] }, review: { findings: {} } }, { floor_key: 'f1', page: 1, geometry: {}, review: null }] },
    });
    const t = (await getTask(ID, 'g1'))!;
    expect(t).toMatchObject({ client: 'Anil Verma', property: 'Villa', address: 'Malviya Nagar, Jaipur, Rajasthan', lat: 26.9, compassCenterDeg: 56, compassEntranceCardinal: 'S', compassLastWallDeg: null });
    expect(t.floors.map((f) => [f.label, f.page, f.geometry])).toEqual([['Floor 1', 1, null], ['Floor 2', 3, { plot: [1] }]]);
    expect(t.photos.map((p) => p.label)).toEqual(['Compass at the centre', 'weird_kind']);
  });
  it('never shows the phone number: a generic name instead, and tolerates a missing property', async () => {
    const server = setup({ order_assignments: { data: { order_id: ID } }, orders: { data: order({ properties: null }) }, order_files: { data: null }, report_workspaces: { data: null } });
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: { full_name: ' ', phone: '919876543210' } } } }));
    expect(await getTask(ID, 'g1')).toMatchObject({ client: 'Client', property: 'Property', propertyType: 'residential', address: '', lat: null, floors: [], photos: [] });
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: null } } }));
    expect((await getTask(ID, 'g1'))!.client).toBe('Client');
    void server;
  });
  it('a floor plan whose link could not be signed is kept (so delivery cannot silently drop it), with an empty url', async () => {
    setup(
      { order_assignments: { data: { order_id: ID } }, orders: { data: order() }, order_files: { data: [file('f1', 'floor_plan'), file('f2', 'floor_plan'), file('ph', 'compass_center')] }, report_workspaces: { data: [] } },
      null,
    );
    const t = (await getTask(ID, 'g1'))!;
    expect(t.floors.map((f) => [f.label, f.url])).toEqual([['Floor 1', ''], ['Floor 2', '']]);
    expect(t.photos).toEqual([]);
  });
  it('lookup errors are logged and the page still opens', async () => {
    setup({ order_assignments: { data: { order_id: ID } }, orders: { data: order() }, order_files: { error: { message: 'x' } }, report_workspaces: { error: { message: 'y' } } });
    expect((await getTask(ID, 'g1'))!.floors).toEqual([]);
  });
});
