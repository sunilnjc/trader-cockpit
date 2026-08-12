export interface SegmentOption<T extends string> {
  label: string;
  value: T;
}

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  className?: string;
  name?: string;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  className,
  name = "segment",
}: SegmentedControlProps<T>) {
  return (
    <div
      aria-label={label}
      className={["segmented-control", className].filter(Boolean).join(" ")}
      role="group"
    >
      {options.map((option) => (
        <button
          aria-pressed={option.value === value}
          className="segmented-control__item"
          key={option.value}
          name={name}
          type="button"
          value={option.value}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
