import { forwardRef, type InputHTMLAttributes } from "react";

export interface BaseInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const BaseInput = forwardRef<HTMLInputElement, BaseInputProps>(function BaseInput(
  { label, error, id, className = "", ...rest },
  ref
) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        className={`rounded-md border px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          error ? "border-destructive" : "border-border"
        } ${className}`}
        {...rest}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
});
