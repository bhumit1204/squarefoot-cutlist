import type { ComponentProps } from 'react';
import './Button.css';

interface Props extends Omit<ComponentProps<'button'>, 'className'> {
  variant?: 'primary' | 'secondary' | 'danger';
}

/** A link that looks like a button, for going to another screen. */
export function LinkButton({ variant = 'primary', ...rest }: Omit<ComponentProps<'a'>, 'className'> & { variant?: 'primary' | 'secondary' }) {
  return <a className={`button button--${variant} button--link`} {...rest} />;
}

export function Button({ variant = 'secondary', type = 'button', ...rest }: Props) {
  return <button className={`button button--${variant}`} type={type} {...rest} />;
}
