import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { LanguageSelector } from './language-selector';

describe('LanguageSelector', () => {
  it('switches the active language, document lang and stored preference', async () => {
    const user = userEvent.setup();
    render(<LanguageSelector />);

    const select = screen.getByRole('combobox', { name: 'Idioma' });
    expect(select).toHaveValue('es');

    await user.selectOptions(select, 'en');

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Language' })).toHaveValue('en');
    });
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem('inventory.language')).toBe('en');
  });
});
