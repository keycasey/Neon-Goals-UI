import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FinanceInstitutionIcon, FinanceInstitutionName } from './FinanceInstitution';

describe('finance institution presentation', () => {
  it.each(['🏦', ' ✈️ ', '👩🏽‍💻', '🇺🇸', '2️⃣'])('keeps one emoji glyph: %s', value => {
    const { container } = render(<>
      <FinanceInstitutionIcon value={value} />
      <FinanceInstitutionName goal={{ institutionIcon: value, accountName: 'Trip savings' }} />
    </>);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent(value.trim());
    expect(screen.getByText('Trip savings')).toBeVisible();
    expect(screen.getAllByText(value.trim())).toHaveLength(1);
  });

  it.each(['Northwestern Community Federal Credit Union', '', '   ', 'wallet', '🏦 Savings Bank', '🏦📈'])(
    'uses a decorative fallback for non-glyph input: %s', value => {
      const { container } = render(<>
        <FinanceInstitutionIcon value={value} />
        <FinanceInstitutionName goal={{ institutionIcon: value, accountName: 'Rainy day' }} />
      </>);
      const icon = container.querySelector('[aria-hidden="true"]');
      expect(icon?.querySelector('svg')).toBeInTheDocument();
      expect(icon?.textContent).toBe('');
      expect(screen.getByText('Rainy day')).toBeVisible();
      if (value.trim() && value !== 'wallet') expect(screen.getByText(value)).toBeVisible();
    }
  );

  it('does not repeat the institution when the account already uses that name', () => {
    render(<FinanceInstitutionName goal={{ institutionIcon: 'Example Credit Union ', accountName: 'Example Credit Union' }} />);
    expect(screen.getAllByText('Example Credit Union')).toHaveLength(1);
  });
});
