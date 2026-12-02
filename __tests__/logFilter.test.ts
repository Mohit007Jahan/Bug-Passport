import { LogEntry } from '../src/types/diagnostics';
import { filterLogEntries } from '../src/utils/logFilter';

const SAMPLE_LOGS: LogEntry[] = [
  {
    id: '1',
    timestampMs: 1000,
    formattedTime: '10:00:00.001',
    pid: 100,
    tid: 100,
    priority: 'D',
    tag: 'NetworkClient',
    message: 'Connecting socket',
    buffer: 'main',
  },
  {
    id: '2',
    timestampMs: 2000,
    formattedTime: '10:00:01.001',
    pid: 100,
    tid: 100,
    priority: 'E',
    tag: 'AndroidRuntime',
    message: 'FATAL EXCEPTION: NullPointerException',
    buffer: 'crash',
  },
  {
    id: '3',
    timestampMs: 3000,
    formattedTime: '10:00:02.001',
    pid: 200,
    tid: 200,
    priority: 'W',
    tag: 'WifiManager',
    message: 'Signal degraded',
    buffer: 'system',
  },
];

describe('filterLogEntries', () => {
  it('filters by priority, tag, and search text', () => {
    const errorsOnly = filterLogEntries(SAMPLE_LOGS, {
      priorities: ['E', 'F'],
      tagQuery: '',
      textQuery: '',
    });
    expect(errorsOnly).toHaveLength(1);
    expect(errorsOnly[0].tag).toBe('AndroidRuntime');

    const byTag = filterLogEntries(SAMPLE_LOGS, {
      priorities: ['V', 'D', 'I', 'W', 'E', 'F'],
      tagQuery: 'wifi',
      textQuery: 'degraded',
    });
    expect(byTag).toHaveLength(1);
    expect(byTag[0].id).toBe('3');
  });

  it('handles 10,000 log lines quickly without exceeding memory', () => {
    const big: LogEntry[] = Array.from({ length: 10000 }, (_, i) => ({
      id: `id-${i}`,
      timestampMs: 1000 + i,
      formattedTime: '10:00:00.000',
      pid: 1,
      tid: 1,
      priority: i % 10 === 0 ? 'E' : 'I',
      tag: i % 10 === 0 ? 'CrashTag' : 'NoiseTag',
      message: `Entry ${i}`,
      buffer: 'main',
    }));

    const t0 = Date.now();
    const res = filterLogEntries(big, {
      priorities: ['E'],
      tagQuery: 'Crash',
      textQuery: 'Entry 9990',
    });
    const elapsed = Date.now() - t0;
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe('id-9990');
    expect(elapsed).toBeLessThan(500);
  });
});
