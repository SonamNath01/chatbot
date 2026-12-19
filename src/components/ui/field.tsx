import { forwardRef, useId } from "react";
import { cn } from "./cn";

export interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string | null;
  trailing?: React.ReactNode;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, hint, error, trailing, className, id, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  const describedBy = error ? `${fid}-err` : hint ? `${fid}-hint` : undefined;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={fid} className="text-fg-2 text-[14px] font-[560]">
        {label}
      </label>
      <div
        className={cn(
          "bg-fg/6 focus-within:bg-fg/10 flex items-center rounded-[14px] pr-1.5 transition-[box-shadow,background-color] duration-200",
          error
            ? "shadow-[inset_0_0_0_1.5px_var(--color-coral)]"
            : "rim focus-within:shadow-[inset_0_0_0_1.5px_var(--color-fg)]",
        )}
      >
        <input
          ref={ref}
          id={fid}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className="placeholder:text-fg-3 h-12 w-full min-w-0 bg-transparent px-4 text-[16px] outline-none"
          {...rest}
        />
        {trailing}
      </div>
      {error ? (
        <p id={`${fid}-err`} role="alert" className="text-coral text-sm">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="text-fg-3 text-sm">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
