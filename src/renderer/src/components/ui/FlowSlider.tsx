import { useState, type InputHTMLAttributes } from 'react';

export interface FlowSliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'min' | 'max' | 'value'> {
  min?: number;
  max?: number;
  value: number;
  containerClassName?: string;
}

/** Range slider backed by the active theme's flowing gradient fill track. */
export function FlowSlider({
  min = 0,
  max = 100,
  value,
  containerClassName,
  className,
  disabled,
  onPointerDown,
  onPointerUp,
  onBlur,
  ...rest
}: FlowSliderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const span = max - min;
  const percent = span > 0 && Number.isFinite(value)
    ? Math.min(100, Math.max(0, ((value - min) / span) * 100))
    : 0;

  return (
    <span
      className={[
        'flow-slider',
        containerClassName,
        isDragging ? 'is-dragging' : '',
        disabled ? 'is-disabled' : '',
      ].filter(Boolean).join(' ')}
    >
      <span className="flow-slider__track" aria-hidden="true">
        <span className="flow-slider__fill" style={{ width: `${percent}%` }} />
      </span>
      <input
        {...rest}
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        className={['flow-slider__input', className].filter(Boolean).join(' ')}
        onPointerDown={(event) => {
          setIsDragging(true);
          onPointerDown?.(event);
        }}
        onPointerUp={(event) => {
          setIsDragging(false);
          onPointerUp?.(event);
        }}
        onBlur={(event) => {
          setIsDragging(false);
          onBlur?.(event);
        }}
      />
    </span>
  );
}
