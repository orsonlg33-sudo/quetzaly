/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useLayoutEffect } from 'react';
import { BudgetPeriod, FinanceEntry, UserSettings } from '../types/finance';
import { formatCents, APP_LOCALE } from '../lib/currency';
import { parseDateKey, formatDateKey } from '../lib/periodMath';
import { computeDailyChartLabelsLayout } from '../lib/chartLabels';
import {
  calculateDailyAverageMetrics,
  getCycleDayMetrics,
  getEntryHomeCents,
  isCountableExpense,
} from '../lib/homeMath';

interface DailyBarChartProps {
  currentEntries: FinanceEntry[];
  activePeriod: BudgetPeriod;
  settings: UserSettings;
  selectedDateFilter: string | null;
  onSelectDateFilter: (dateStr: string | null) => void;
}

export const DailyBarChart: React.FC<DailyBarChartProps> = ({
  currentEntries,
  activePeriod,
  settings,
  selectedDateFilter,
  onSelectDateFilter,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [chartWidthPx, setChartWidthPx] = useState<number>(328);
  const containerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) {
        setChartWidthPx(nextWidth);
      }
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        updateWidth();
      });
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  const currency = settings.homeCurrency;

  const startDate = parseDateKey(activePeriod.startDate);
  const dayMetrics = getCycleDayMetrics(activePeriod);
  const avgMetrics = calculateDailyAverageMetrics(currentEntries, activePeriod);
  const { totalDays, todayKey } = dayMetrics;
  const { averageDailyCents, hasAverage } = avgMetrics;

  const daysData: Array<{
    dateKey: string;
    dayNum: number;
    shortMonthDay: string;
    formattedDateLabel: string;
    totalCents: number;
  }> = [];

  const dailyMap = new Map<string, number>();

  for (const e of currentEntries) {
    if (isCountableExpense(e)) {
      const amt = getEntryHomeCents(e);
      const prev = dailyMap.get(e.date) || 0;
      dailyMap.set(e.date, prev + amt);
    }
  }

  let todayIndex = -1;

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const dateKey = formatDateKey(d);
    if (dateKey === todayKey) {
      todayIndex = i;
    }
    const dayNum = i + 1;
    const shortMonthDay = d.toLocaleDateString(APP_LOCALE, { month: 'short', day: 'numeric' });
    const formattedDateLabel = d.toLocaleDateString(APP_LOCALE, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const totalCents = dailyMap.get(dateKey) || 0;

    daysData.push({
      dateKey,
      dayNum,
      shortMonthDay,
      formattedDateLabel,
      totalCents,
    });
  }

  const todayData = todayIndex >= 0 ? daysData[todayIndex] : null;
  const todayTotalCents = todayData ? todayData.totalCents : 0;

  const maxDailyCents = Math.max(
    1,
    hasAverage ? averageDailyCents * 1.5 : 0,
    ...daysData.map((d) => d.totalCents)
  );
  const avgHeightPct =
    hasAverage && averageDailyCents > 0
      ? Math.min(95, Math.max(5, (averageDailyCents / maxDailyCents) * 100))
      : 0;

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!containerRef.current || daysData.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, x / rect.width));
    const index = Math.min(daysData.length - 1, Math.floor(pct * daysData.length));
    setHoveredIndex(index);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    handlePointerMove(e);
  };

  const handlePointerUp = () => {
    if (hoveredIndex !== null) {
      const targetDate = daysData[hoveredIndex].dateKey;
      if (selectedDateFilter === targetDate) {
        onSelectDateFilter(null);
      } else {
        onSelectDateFilter(targetDate);
      }
    }
  };

  const activeIndex = hoveredIndex;
  const activeDay = activeIndex !== null ? daysData[activeIndex] : null;
  const activeCenterPct =
    activeIndex !== null && daysData.length > 0
      ? ((activeIndex + 0.5) / daysData.length) * 100
      : 50;

  const startDateLabel = daysData[0]?.shortMonthDay ?? '';
  const endDateLabel = daysData[daysData.length - 1]?.shortMonthDay ?? '';
  const axisLayout = computeDailyChartLabelsLayout({
    totalDays: daysData.length,
    todayIndex,
    startDateLabel,
    endDateLabel,
    containerWidthPx: chartWidthPx,
  });

  return (
    <div className="w-full flex flex-col gap-2 py-3 select-none">
      {/* Title & One-line summary */}
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">
          Daily spending
        </h3>
        <p className="text-xs text-[var(--text-secondary)]">
          Today <strong className="text-[var(--text-primary)]">{formatCents(todayTotalCents, currency)}</strong>
          {hasAverage && (
            <>
              {' · '}average {formatCents(averageDailyCents, currency)} a day
            </>
          )}
        </p>
      </div>

      {/* Chart Plotting Area directly on canvas */}
      <div className="relative pt-8 pb-1">
        {/* Dark Tooltip when dragging/tapping, anchored inside chart edges */}
        {activeDay && activeIndex !== null && (
          <div
            className={`absolute top-0 pointer-events-none transition-all duration-75 z-20 ${
              activeCenterPct < 22 || activeCenterPct > 78 ? '' : '-translate-x-1/2'
            }`}
            style={
              activeCenterPct < 22
                ? { left: 0 }
                : activeCenterPct > 78
                ? { right: 0 }
                : { left: `${activeCenterPct}%` }
            }
          >
            <div className="bg-[#14150F] text-[#F2F1EA] dark:bg-[#222520] dark:text-[#F2F1EA] text-[11.5px] font-semibold px-2 py-1 rounded-md shadow-lg whitespace-nowrap border border-white/10">
              {activeDay.formattedDateLabel} · {formatCents(activeDay.totalCents, currency)}
            </div>
          </div>
        )}

        {/* Plotting area with bars and dashed average line */}
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => setHoveredIndex(null)}
          className="relative w-full h-36 flex items-end justify-between gap-[2px] touch-none cursor-pointer"
        >
          {/* Dashed Average Line across chart */}
          {hasAverage && averageDailyCents > 0 && (
            <div
              className="absolute left-0 right-0 border-b border-dashed border-[var(--text-secondary)]/40 pointer-events-none z-0 flex items-center justify-end"
              style={{ bottom: `${avgHeightPct}%` }}
            >
              <span className="text-[11.5px] text-[var(--text-secondary)] pr-1 -translate-y-2">
                avg
              </span>
            </div>
          )}

          {/* Continuous thin baseline across the chart */}
          <div className="absolute left-0 right-0 bottom-0 h-[1px] bg-[var(--border-subtle)] pointer-events-none" />

          {/* Bars */}
          {daysData.map((day, idx) => {
            const isToday = day.dateKey === todayKey;
            const hasSpend = day.totalCents > 0;
            const heightPct = hasSpend ? (day.totalCents / maxDailyCents) * 100 : 0;
            const isHovered = hoveredIndex === idx;
            const isSelected = selectedDateFilter === day.dateKey;

            return (
              <div
                key={day.dateKey}
                className="flex-1 flex flex-col justify-end h-full min-w-0 z-10"
              >
                {hasSpend ? (
                  <div
                    style={{
                      height: `${Math.max(4, Math.round(heightPct))}%`,
                      backgroundColor: isToday
                        ? 'var(--accent)' // Full Amber
                        : isHovered || isSelected
                        ? 'rgba(232, 163, 23, 0.7)'
                        : 'rgba(232, 163, 23, 0.28)', // Soft amber tint
                    }}
                    className="w-full rounded-t-xs transition-all"
                  />
                ) : (
                  <div className="h-0 w-full" />
                )}
              </div>
            );
          })}
        </div>

        {/* Axis Labels: non-overlapping start, Today, and end labels inside chart bounds */}
        <div className="relative w-full h-6 pt-2 text-[12px] font-medium text-[var(--text-secondary)]">
          {axisLayout.showStart && (
            <span className="absolute left-0 bottom-0 whitespace-nowrap">
              {axisLayout.startIsTodayCombined ? (
                <>
                  <span className="font-semibold text-[var(--text-primary)]">Today</span>
                  <span> · {startDateLabel}</span>
                </>
              ) : (
                axisLayout.startText
              )}
            </span>
          )}

          {axisLayout.showToday && (
            <span
              className="absolute bottom-0 whitespace-nowrap font-semibold text-[var(--text-primary)]"
              style={{ left: `${axisLayout.todayLeftPx}px` }}
            >
              {axisLayout.todayText}
            </span>
          )}

          {axisLayout.showEnd && (
            <span className="absolute right-0 bottom-0 whitespace-nowrap">
              {axisLayout.endIsTodayCombined ? (
                <>
                  <span className="font-semibold text-[var(--text-primary)]">Today</span>
                  <span> · {endDateLabel}</span>
                </>
              ) : (
                axisLayout.endText
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

