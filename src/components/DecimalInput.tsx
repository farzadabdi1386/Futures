import React, { useState, useEffect } from "react";

interface DecimalInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number;
  onValueChange: (val: number) => void;
}

export default function DecimalInput({
  value,
  onValueChange,
  className,
  ...props
}: DecimalInputProps) {
  const [localValue, setLocalValue] = useState<string>(value === 0 ? "" : value.toString());

  useEffect(() => {
    // Only sync from upstream if it differs numerically
    const parsed = parseFloat(localValue);
    if (isNaN(parsed)) {
      if (value !== 0) setLocalValue(value.toString());
    } else {
      if (parsed !== value) {
        setLocalValue(value === 0 ? "" : value.toString());
      }
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow typing numbers, decimals, and negative signs
    if (/^-?\d*\.?\d*$/.test(raw) || raw === "") {
        setLocalValue(raw);
        if (raw === "" || raw === "-") {
          onValueChange(0);
        } else {
          const num = parseFloat(raw);
          if (!isNaN(num)) {
            onValueChange(num);
          }
        }
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    let raw = localValue;
    // clean up dangling decimals like "5." -> "5"
    if (raw.endsWith(".")) {
      raw = raw.slice(0, -1);
      setLocalValue(raw);
    }
    if (raw === "" || raw === "-") {
      onValueChange(0);
    } else {
      onValueChange(parseFloat(raw));
    }
    props.onBlur?.(e);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
      {...props}
    />
  );
}
