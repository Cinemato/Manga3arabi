import { useLanguage } from '../../i18n.jsx';
import { Logo } from './Navbar.jsx';

export default function Footer() {
  const { t } = useLanguage();
  const links = [
    { label: t.footer.links.terms, href: '/terms' },
    { label: t.footer.links.privacy, href: '/privacy' },
    { label: t.footer.links.copyright, href: '/copyright' },
    { label: t.footer.links.contact, href: '/contact' },
  ];

  return (
    <footer className="border-t-[4px] border-manga-ink bg-white">
      <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">

        <div>
          <Logo className="h-10" />
          <p className="mt-2 text-sm text-gray-500 max-w-md leading-relaxed">{t.footer.disclaimer}</p>
        </div>

        <nav className="flex flex-wrap gap-x-8 gap-y-2" aria-label={t.footer.navLabel}>
          {links.map((link) => (
            <a key={link.href} href={link.href} className="text-sm font-bold text-gray-600 hover:text-manga-red transition-colors">
              {link.label}
            </a>
          ))}
        </nav>

      </div>
    </footer>
  );
}
