'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import PrismLogo from '@/components/PrismLogo';
import { useServer } from '@/lib/server';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/review', label: 'Review' },
  { href: '/github', label: 'GitHub' },
  { href: '/chat', label: 'Chat' },
  { href: '/docs', label: 'Docs' },
  { href: '/settings', label: 'Settings' },
];

export default function Navigation() {
  const pathname = usePathname();
  // Wake the free-tier API as soon as anyone lands, so it is warm by the time they scan.
  useServer();

  return (
    <>
      <nav className="nav" aria-label="Primary">
        <Link href="/" className="nav-brand" aria-label="PRISM home">
          <div className="nav-brand-icon">
            <PrismLogo size={24} />
          </div>
          <span className="nav-brand-text">Prism</span>
        </Link>

        <div className="nav-right">
          <div className="nav-links">
            {NAV.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} className={`nav-link ${pathname === href ? 'active' : ''}`}>
                {label}
              </Link>
            ))}
          </div>
        </div>
      </nav>
      <span id="main" tabIndex={-1} />
    </>
  );
}
