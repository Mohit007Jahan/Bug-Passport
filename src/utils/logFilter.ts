import { LogEntry, LogPriority } from '../types/diagnostics';

export interface LogFilterCriteria {
  priorities: LogPriority[];
  tagQuery: string;
  textQuery: string;
}

export function filterLogEntries(
  entries: LogEntry[],
  criteria: LogFilterCriteria,
): LogEntry[] {
  const tagQ = criteria.tagQuery.trim().toLowerCase();
  const textQ = criteria.textQuery.trim().toLowerCase();
  const allowed = new Set(criteria.priorities);

  return entries.filter(entry => {
    if (!allowed.has(entry.priority)) {
      return false;
    }
    if (tagQ && !entry.tag.toLowerCase().includes(tagQ)) {
      return false;
    }
    if (
      textQ &&
      !entry.message.toLowerCase().includes(textQ) &&
      !entry.tag.toLowerCase().includes(textQ)
    ) {
      return false;
    }
    return true;
  });
}
