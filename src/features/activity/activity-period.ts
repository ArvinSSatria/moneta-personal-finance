import { endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek, subMonths, subWeeks, subDays } from 'date-fns';

export type PeriodFilter = 'all' | 'today' | 'yesterday' | 'this-week' | 'last-week' |
  'this-month' | 'last-month' | 'day' | 'month' | 'range';

export type PeriodSelection = {
  period: PeriodFilter;
  selectedDate: string;
  selectedMonth: string;
  dateFrom: string;
  dateTo: string;
};

export function activityDateRange(selection: PeriodSelection, today = new Date()): { dateFrom?: string; dateTo?: string } {
  const singleDay = (date: Date) => {
    const value = format(date, 'yyyy-MM-dd');
    return { dateFrom: value, dateTo: value };
  };
  switch (selection.period) {
    case 'all': return {};
    case 'today': return singleDay(today);
    case 'yesterday': return singleDay(subDays(today, 1));
    case 'day': return singleDay(parseISO(selection.selectedDate));
    case 'this-week': return { dateFrom: format(startOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      dateTo: format(endOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd') };
    case 'last-week': {
      const week = subWeeks(today, 1);
      return { dateFrom: format(startOfWeek(week, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
        dateTo: format(endOfWeek(week, { weekStartsOn: 1 }), 'yyyy-MM-dd') };
    }
    case 'this-month': return { dateFrom: format(startOfMonth(today), 'yyyy-MM-dd'), dateTo: format(endOfMonth(today), 'yyyy-MM-dd') };
    case 'last-month': {
      const month = subMonths(today, 1);
      return { dateFrom: format(startOfMonth(month), 'yyyy-MM-dd'), dateTo: format(endOfMonth(month), 'yyyy-MM-dd') };
    }
    case 'month': {
      const month = parseISO(selection.selectedMonth);
      return { dateFrom: format(startOfMonth(month), 'yyyy-MM-dd'), dateTo: format(endOfMonth(month), 'yyyy-MM-dd') };
    }
    case 'range': return { dateFrom: selection.dateFrom, dateTo: selection.dateTo };
  }
}
