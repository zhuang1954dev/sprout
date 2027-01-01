interface Props<T> {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
  className?: string
  disabled?: boolean
}

/** 多選一：並排的選項，目前的選項為白底 */
export function Segmented<T extends string | number | boolean>({ label, options, value, onChange, className = '', disabled }: Props<T>) {
  return (
    <div role="radiogroup" aria-label={label} aria-disabled={disabled} className={`flex flex-none rounded-lg bg-segment p-0.75 ${className}`}>
      {options.map(([option, text]) => (
        <button
          key={String(option)}
          type="button"
          role="radio"
          aria-checked={value === option}
          className="cursor-pointer rounded-md border-none bg-transparent px-2.25 py-0.75 font-family-inherit text-13 text-ink aria-checked:bg-white aria-checked:font-semibold aria-checked:shadow-segment mobile:min-h-9 mobile:px-2"
          onClick={() => onChange(option)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
