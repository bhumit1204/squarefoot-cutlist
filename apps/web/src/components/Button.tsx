import type { ComponentProps } from 'react';
import './Button.css';

interface Props extends Omit<ComponentProps<'button'>, 'className'> {
  variant?: 'primary' | 'secondary' | 'danger';
}

export function Button({ variant = 'secondary', type = 'button', ...rest }: Props) {
  return <button className={`button button--${variant}`} type={type} {...rest} />;
}
