import { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { ContentType } from "recharts/types/component/Tooltip";

/** The colours of the app's tooltips (components/ui/tooltip.tsx), so the chart ones look the same */
export const CHART_TOOLTIP_CLASS_NAME =
  "bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs";

export const ChartTooltip: ContentType<ValueType, NameType> | undefined = ({ active, payload }) => {
  if (active && payload && payload.length) {
    return (
      <div className={CHART_TOOLTIP_CLASS_NAME}>
        <ul>
          {payload.map((item, index) => (
            <li key={`tooltip-item-${index}`}>
              <p className="font-semibold">{item.payload.name}</p>
              <p>{`Value: ${item.value}`}</p>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return null;
};

export const ChartLabelTooltip: ContentType<ValueType, NameType> | undefined = ({
  active,
  payload,
}) => {
  if (active && payload && payload.length) {
    return <p className={CHART_TOOLTIP_CLASS_NAME}>{payload[0].payload.name}</p>;
  }

  return null;
};
