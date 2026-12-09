"use client";

import { FC, RefObject, useEffect, useState } from "react";

import { createPortal } from "react-dom";

import { formatHA } from "@/lib/formats";
import { cn } from "@/lib/utils";

import { CHART_TOOLTIP_CLASS_NAME } from "@/components/chart/tooltip";

/** Distance in pixels between the cursor and the tooltip */
const OFFSET = 16;
/** Maximum width of the tooltip in pixels */
const MAX_WIDTH = 240;
/** Minimum distance in pixels between the tooltip and the edges of the viewport */
const VIEWPORT_MARGIN = 8;

/** The cursor and the centre of the chart, in pixels from the viewport's top left corner */
interface Cursor {
  x: number;
  y: number;
  centerX: number;
  centerY: number;
}

/** Maximum width that fits in `space` when `share` of the tooltip's width is on that side of its anchor */
const fitWidth = (space: number, share: number) => (share > 0 ? space / share : Infinity);

/**
 * Places the tooltip next to the cursor, on the side away from the centre of the chart, so it covers as little of the
 * centre label as possible: the tooltip's edge or corner closest to the centre is put next to the cursor. Its width is
 * limited so it stays in the viewport.
 */
const getPlacement = ({ x, y, centerX, centerY }: Cursor) => {
  const distance = Math.hypot(x - centerX, y - centerY) || 1;
  const directionX = (x - centerX) / distance;
  const directionY = (y - centerY) / distance;
  const anchorX = x + directionX * OFFSET;
  const anchorY = y + directionY * OFFSET;

  return {
    transform: `translate(${anchorX}px, ${anchorY}px) translate(${(directionX - 1) * 50}%, ${(directionY - 1) * 50}%)`,
    maxWidth: Math.min(
      MAX_WIDTH,
      fitWidth(anchorX - VIEWPORT_MARGIN, (1 - directionX) / 2),
      fitWidth(window.innerWidth - VIEWPORT_MARGIN - anchorX, (1 + directionX) / 2),
    ),
  };
};

interface PieChartTooltipProps {
  /** The element of the chart, whose centre is the centre of the pie */
  chartRef: RefObject<HTMLDivElement | null>;
  /** The selected slice, or `null` to hide the tooltip */
  slice: { label: string; value: number } | null;
}

/**
 * Tooltip of the pie chart, next to the pointer (the cursor, or the finger where it tapped). It tracks the pointer
 * itself, so the chart doesn't re-render when it moves, and is rendered in the body so the containers of the chart
 * don't clip it.
 */
export const PieChartTooltip: FC<PieChartTooltipProps> = ({ chartRef, slice }) => {
  const [cursor, setCursor] = useState<Cursor | null>(null);

  useEffect(() => {
    const chart = chartRef.current;

    if (!chart) return;

    const onPointer = (event: PointerEvent) => {
      const rect = chart.getBoundingClientRect();

      setCursor({
        x: event.clientX,
        y: event.clientY,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
      });
    };

    chart.addEventListener("pointermove", onPointer);
    chart.addEventListener("pointerdown", onPointer);
    return () => {
      chart.removeEventListener("pointermove", onPointer);
      chart.removeEventListener("pointerdown", onPointer);
    };
  }, [chartRef]);

  if (!slice || !cursor) return null;

  return createPortal(
    <div
      className={cn(CHART_TOOLTIP_CLASS_NAME, "pointer-events-none fixed top-0 left-0 z-50")}
      style={getPlacement(cursor)}
    >
      <p className="font-semibold">{slice.label}</p>
      <p>{formatHA(slice.value)}</p>
    </div>,
    document.body,
  );
};
