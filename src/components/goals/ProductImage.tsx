import { useState } from 'react';
import { Package } from 'lucide-react';

type Props = { src?: string | null; alt: string; className: string };

export function ProductImage(props: Props) {
  // A new selection should get a fresh load, even after a previous URL failed.
  return <ProductImageSource key={props.src} {...props} />;
}

function ProductImageSource({ src, alt, className }: Props) {
  const [failed, setFailed] = useState(false);
  if (!src?.trim() || failed) {
    return (
      <div
        role="img"
        aria-label={`Image unavailable for ${alt}`}
        className="grid h-full w-full place-items-center bg-gradient-to-br from-primary/15 via-muted to-secondary/20 text-muted-foreground"
      >
        <Package aria-hidden="true" className="h-1/3 w-1/3 max-h-12 max-w-12" strokeWidth={1.5} />
      </div>
    );
  }
  return <img src={src} alt={alt} className={className} onError={() => setFailed(true)} />;
}
