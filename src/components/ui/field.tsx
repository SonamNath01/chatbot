import { forwardRef, useId } from "react";
import { cn } from "./cn";

export interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string | null;
  trailing?: React.ReactNode;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, error, trailing, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  const describedBy = error ? `${fid}-err` : hint ? `${fid}-hint` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={fid} className="micro text-ink-3 house:text-house-ink-3">
        {label}
      </label>
      <div className={cn("flex items-center border-b transition-colors focus-within:border-[var(--fg)]", error ? "border-exit" : "border-rule-strong house:border-house-3")}>
        <input
          ref={ref}
          id={fid}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className="h-11 w-full bg-transparent text-[16px] outline-none placeholder:text-ink-3/70"
          {...rest}
        />
        {trailing}
      </div>
      {error ? (
        <p id={`${fid}-err`} role="alert" className="text-sm text-exit">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="text-sm text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
