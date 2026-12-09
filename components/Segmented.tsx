"use client";

interface Option<T extends string> {
  value: T;
  label: string;
  lang?: string;
  disabled?: boolean;
  hint?: string;
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm text-muted">{label}</legend>
      <div className="inline-flex flex-wrap rounded-lg border border-line bg-sheet p-1">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <label
              key={o.value}
              title={o.hint}
              className={`relative cursor-pointer rounded-md px-3 py-1.5 text-[0.95rem] transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-stamp ${
                active ? "bg-green text-white" : "text-ink hover:bg-green-tint"
              } ${o.disabled ? "cursor-not-allowed opacity-45 hover:bg-transparent" : ""}`}
            >
              <input
                type="radio"
                className="sr-only"
                name={label}
                value={o.value}
                checked={active}
                disabled={o.disabled}
                onChange={() => onChange(o.value)}
              />
              <span lang={o.lang} className={o.lang === "ur" ? "urdu leading-none" : undefined}>
                {o.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
