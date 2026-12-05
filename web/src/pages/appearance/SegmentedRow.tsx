import { Segmented, type SegmentOption } from "../../design/Segmented";

type Props<T extends string> = {
  title: string;
  description: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** A setting with a name, a line saying what it does, and a short list of choices at the right, one of which is on. */
export function SegmentedRow<T extends string>({ title, description, options, value, onChange }: Readonly<Props<T>>) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-2">
      <div className="min-w-0 flex-1">
        <h3 className="m-0 text-base font-medium leading-5 text-ink">{title}</h3>
        <p className="m-0 mt-0.5 text-sm text-ink-3">{description}</p>
      </div>
      <Segmented label={title} options={options} value={value} onChange={onChange} />
    </div>
  );
}
