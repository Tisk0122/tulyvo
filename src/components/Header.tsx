import { Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { CATEGORIES } from '../data/categories';
import { getToolsByCategory } from '../data/tools';
import { IS_MAC } from '../hooks/useHotkeys';
import { Kbd } from './Kbd';
import { Logo } from './Logo';
import { SearchOverlay } from './SearchOverlay';
import { ToolIcon } from './ToolIcon';

function MobileNav({ onClose }: { onClose: () => void }) {
  const location = useLocation();

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const mainLinks = [
    { to: '/#tools', label: 'すべてのツール' },
    { to: '/#categories', label: 'カテゴリー' },
    { to: '/pricing', label: '料金プラン' },
  ];

  return (
    <>
      <div className="mobile-nav-backdrop" onClick={onClose} aria-hidden="true" />
      <nav className="mobile-nav" id="mobile-nav" aria-label="モバイルナビゲーション">
        <div className="mobile-nav-section">
          <p className="mobile-nav-heading">メニュー</p>
          <ul className="mobile-nav-list">
            {mainLinks.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className={`mobile-nav-link ${location.pathname === link.to ? 'is-current' : ''}`.trim()}
                  onClick={onClose}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="mobile-nav-section">
          <p className="mobile-nav-heading">カテゴリー</p>
          <ul className="mobile-nav-list">
            {CATEGORIES.map((category) => (
              <li key={category.id}>
                <Link
                  to={`/category/${category.id}`}
                  className={`mobile-category-link ${location.pathname === `/category/${category.id}` ? 'is-current' : ''}`.trim()}
                  onClick={onClose}
                >
                  <span className="tool-icon tool-icon--sm" data-cat={category.id}>
                    <ToolIcon name={category.icon} size={16} />
                  </span>
                  <span>{category.name}</span>
                  <span className="mobile-category-count">{getToolsByCategory(category.id).length}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <p className="mobile-nav-note">登録不要。入力した内容は、この端末のブラウザ内で処理されます。</p>
      </nav>
    </>
  );
}

export function Header() {
  const [searchOpen, setSearchOpen] = useState(false);
  // メニューを開いた時点の location.key を保持し、ページ遷移したら自動的に閉じる
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const menuOpen = menuOpenAt !== null && menuOpenAt === location.key;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMenuOpenAt(null);
        setSearchOpen((current) => !current);
        return;
      }
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        const isTyping =
          target !== null &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (!isTyping && !searchOpen) {
          event.preventDefault();
          setMenuOpenAt(null);
          setSearchOpen(true);
        }
        return;
      }
      if (event.key === 'Escape') {
        setMenuOpenAt(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchOpen]);

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Logo onClick={() => setMenuOpenAt(null)} />

          <nav className="main-nav" aria-label="メインナビゲーション">
            <Link to="/#tools" className="nav-link">
              ツール
            </Link>
            <Link to="/#categories" className="nav-link">
              カテゴリー
            </Link>
            <Link to="/pricing" className={`nav-link ${location.pathname === '/pricing' ? 'is-current' : ''}`.trim()}>
              料金プラン
            </Link>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="search-trigger"
              onClick={() => {
                setMenuOpenAt(null);
                setSearchOpen(true);
              }}
              aria-haspopup="dialog"
            >
              <Search size={16} aria-hidden="true" />
              <span className="search-trigger-label">ツールを検索</span>
              <span className="search-trigger-kbd" aria-hidden="true">
                <Kbd>{IS_MAC ? '⌘' : 'Ctrl'}</Kbd>
                <Kbd>K</Kbd>
              </span>
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'ライトモードに切り替える' : 'ダークモードに切り替える'}
              title={theme === 'dark' ? 'ライトモードに切り替える' : 'ダークモードに切り替える'}
            >
              {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="icon-btn menu-toggle"
              onClick={() => setMenuOpenAt(menuOpen ? null : location.key)}
              aria-label={menuOpen ? 'メニューを閉じる' : 'メニューを開く'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
            >
              {menuOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen ? <MobileNav onClose={() => setMenuOpenAt(null)} /> : null}
      {searchOpen ? <SearchOverlay onClose={() => setSearchOpen(false)} /> : null}
    </>
  );
}
