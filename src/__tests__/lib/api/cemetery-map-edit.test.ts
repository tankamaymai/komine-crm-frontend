import {
  addFrame,
  getUnplacedPlots,
  setFramePlots,
  splitFrame,
  undoFrame,
} from '@/lib/api/cemetery-map';
import * as client from '@/lib/api/client';
import type { MapPoint } from '@/lib/cemetery-map/types';

jest.mock('@/lib/api/client');
const BASE = '/plots/inventory/cemetery-map';
const corners: MapPoint[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const updatedAt = '2026-01-01T00:00:00.000Z';

describe('地図を直す窓口', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(client.shouldUseMockData).mockReturnValue(false);
  });

  it('それぞれの窓口へ、決めた形で送る', async () => {
    await getUnplacedPlots();
    expect(client.apiGet).toHaveBeenCalledWith(`${BASE}/unplaced`);

    const plots = { updatedAt, physicalPlotIds: ['p1'] };
    await setFramePlots('f1', plots);
    expect(client.apiPut).toHaveBeenCalledWith(`${BASE}/frames/f1/plots`, plots);

    const added = { sectionKey: '見本', label: null, corners, physicalPlotIds: [] };
    await addFrame(added);
    expect(client.apiPost).toHaveBeenCalledWith(`${BASE}/frames`, added);

    const split = { updatedAt, parts: [] };
    await splitFrame('f1', split);
    expect(client.apiPost).toHaveBeenCalledWith(`${BASE}/frames/f1/split`, split);

    await undoFrame('f1', updatedAt);
    expect(client.apiDelete).toHaveBeenCalledWith(
      `${BASE}/frames/f1?updatedAt=2026-01-01T00%3A00%3A00.000Z`
    );
  });

  it('見本のデータの時は、直せたことにしない', async () => {
    jest.mocked(client.shouldUseMockData).mockReturnValue(true);
    expect((await undoFrame('f1', updatedAt)).success).toBe(false);
    expect((await addFrame({ sectionKey: '見本', label: null, corners, physicalPlotIds: [] })).success).toBe(false);
    expect(client.apiDelete).not.toHaveBeenCalled();
    expect(client.apiPost).not.toHaveBeenCalled();
  });
});
