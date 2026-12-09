"use client";

import { FC, PointerEvent, useEffect, useRef, useState } from "react";

import { Label, Pie, PieChart as RePieChart, Sector } from "recharts";
import { PieSectorDataItem } from "recharts/types/polar/Pie";

import { PieChartTooltip } from "@/components/chart/pie/tooltip";
import { ValidIndicatorData } from "@/components/chart/types";
import { ChartConfig, ChartContainer } from "@/components/ui/chart";

const formatCenterPercentage = (percentage: number) =>
  percentage > 0 && percentage < 0.05 ? "<0.1%" : `${percentage.toFixed(1)}%`;

/** Index of the slice under the pointer, in the order of the chart's data, or `null` if it isn't on a slice */
const getSliceIndex = (chart: HTMLElement, target: EventTarget) => {
  const sector = target instanceof Element ? target.closest(".recharts-pie-sector") : null;

  if (!sector) return null;

  return Array.from(chart.querySelectorAll(".recharts-pie-sector")).indexOf(sector);
};

const PieChart: FC<{ data: ValidIndicatorData[] }> = ({ data }) => {
  const chartRef = useRef<HTMLDivElement>(null);
  // The slice is selected from pointer events rather than Recharts' mouse enter and leave events, which touch screens
  // only fire on some taps: hovered with a mouse, tapped with a finger or a pen
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const activeIndex = selectedIndex ?? 0;
  const sorted = [...(data || [])].sort((a, b) => b.value - a.value);
  const center = sorted?.[activeIndex];
  const showPercentageValue = sorted.length === 1 && sorted[0]?.unit === "%";
  const isSelected = selectedIndex !== null;

  // A tap outside the chart or a scroll unselects the slice, as the tooltip would stay where the pointer was
  useEffect(() => {
    if (!isSelected) return;

    const unselect = () => setSelectedIndex(null);
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!chartRef.current?.contains(event.target as Node)) unselect();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("scroll", unselect, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("scroll", unselect, true);
    };
  }, [isSelected]);

  const selectSlice = (event: PointerEvent<HTMLDivElement>) => {
    if (showPercentageValue) return;

    setSelectedIndex(getSliceIndex(event.currentTarget, event.target));
  };
  const isHectares = sorted[0]?.unit === "ha";
  const total = sorted.reduce((acc, d) => acc + d.value, 0);
  const centerPercentage =
    center && isHectares ? (total > 0 ? (center.value / total) * 100 : 0) : center?.value;
  const chartData = showPercentageValue
    ? [
        {
          name: sorted[0].label,
          value: sorted[0].value,
          fill: sorted[0].color,
        },
        {
          name: "",
          value: Math.max(0, 100 - sorted[0].value),
          fill: "rgba(10, 67, 92, 0.30)",
        },
      ]
    : sorted.map((d) => ({
        name: d.label,
        value: d.value,
        fill: d.color,
      }));

  const chartConfig = sorted.reduce<ChartConfig>((acc, d) => {
    acc[d.label] = { label: d.label, color: d.color };
    return acc;
  }, {});

  return (
    <>
      <ChartContainer
        ref={chartRef}
        config={chartConfig}
        className="mx-auto aspect-square max-h-[250px]"
        onPointerMove={(event) => {
          if (event.pointerType === "mouse") selectSlice(event);
        }}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse") selectSlice(event);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setSelectedIndex(null);
        }}
      >
        <RePieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            startAngle={90}
            endAngle={-270}
            innerRadius={85}
            activeIndex={activeIndex}
            activeShape={
              !showPercentageValue
                ? (props: PieSectorDataItem) => (
                    <Sector {...props} stroke="#ffffff" strokeWidth={2} />
                  )
                : undefined
            }
          >
            <Label
              content={({ viewBox }) => {
                if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                  return (
                    <foreignObject
                      x={(viewBox.cx || 0) - 70}
                      y={(viewBox.cy || 0) - 50}
                      width={140}
                      height={100}
                    >
                      <div className="flex h-full flex-col items-center justify-center px-4 py-2 text-center">
                        <div className="fill-foreground mb-3 text-4xl leading-none font-bold">
                          {centerPercentage !== undefined
                            ? formatCenterPercentage(centerPercentage)
                            : ""}
                        </div>
                        <div className="fill-foreground text-sm leading-tight font-normal break-words">
                          {center ? center.label : ""}
                        </div>
                      </div>
                    </foreignObject>
                  );
                }
              }}
            />
          </Pie>
        </RePieChart>
      </ChartContainer>
      {isHectares && (
        <PieChartTooltip chartRef={chartRef} slice={isSelected ? (center ?? null) : null} />
      )}
    </>
  );
};

export default PieChart;
