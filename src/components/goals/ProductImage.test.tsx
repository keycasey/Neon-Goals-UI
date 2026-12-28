import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProductImage } from './ProductImage';

describe('product image', () => {
  it.each([undefined, '  '])('shows a labelled fallback for %s', src => {
    render(<ProductImage src={src} alt="Deck" className="thumbnail" />);
    expect(screen.getByRole('img', { name: 'Image unavailable for Deck' })).toBeVisible();
    expect(screen.queryByAltText('Deck')).toBeNull();
  });

  it('replaces a failed image and loads a new selection', () => {
    const image = (src: string) => <ProductImage src={src} alt="Deck" className="thumbnail" />;
    const { rerender } = render(image('/first.png'));
    fireEvent.error(screen.getByAltText('Deck'));
    expect(screen.getByRole('img', { name: 'Image unavailable for Deck' })).toBeVisible();
    rerender(image('/second.png'));
    expect(screen.getByAltText('Deck')).toHaveAttribute('src', '/second.png');
    expect(screen.queryByLabelText('Image unavailable for Deck')).toBeNull();
  });
});
