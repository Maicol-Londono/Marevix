import Image from 'next/image';

export function BrandMark({ size = 28 }: { size?: number }) {
  return <Image src="/brand/icono.png" width={size} height={size} alt="" aria-hidden="true" priority className="brand-mark" />;
}
export function Brand() {
  return <span className="brand"><BrandMark size={34} /> <span className="brand-name">MAREVIX</span></span>;
}
export function BrandLogo() {
  return <Image src="/brand/logo.png" width={760} height={405} alt="MAREVIX: contenido con dirección" priority className="hero-logo" />;
}
