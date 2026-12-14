import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { ThemeProvider } from '@/shared/theme/theme-provider';

import { ThemeToggle } from './theme-toggle';

describe('ThemeToggle', () => {
  it('cycles light, dark and system modes and persists the preference', async () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const toggle = screen.getByRole('button', { name: /Cambiar tema/ });
    expect(document.documentElement).not.toHaveClass('dark');

    await user.click(toggle);
    expect(window.localStorage.getItem('inventory.theme')).toBe('light');
    expect(document.documentElement).not.toHaveClass('dark');

    await user.click(toggle);
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem('inventory.theme')).toBe('dark');
    expect(meta.content).toBe('#09090b');

    await user.click(toggle);
    expect(window.localStorage.getItem('inventory.theme')).toBe('system');
    expect(meta.content).toBe('#fafafa');
    meta.remove();
    expect(document.documentElement).not.toHaveClass('dark');
  });
});
