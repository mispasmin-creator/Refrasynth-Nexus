import type { MouseEvent } from 'react';

export function closeOnBackdropClick(event: MouseEvent<HTMLElement>, onClose: () => void, disabled = false) {
  if (!disabled && event.target === event.currentTarget) onClose();
}
