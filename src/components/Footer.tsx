import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CATEGORIES } from '../data/categories';
import { Logo } from './Logo';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo />
          <p className="footer-catch">
            <span className="footer-concept">Every task, effortlessly.</span>
            <span>Tulyvo（トゥリーヴォ）は、必要なツールを必要なときに使えるオンラインツール集です。</span>
          </p>
          <p className="footer-privacy">
            <ShieldCheck size={15} aria-hidden="true" />
            入力した内容は、サーバーに送信されません。
          </p>
        </div>

        <div className="footer-col">
          <h2 className="footer-heading">カテゴリー</h2>
          <ul className="footer-links footer-links--categories">
            {CATEGORIES.map((category) => (
              <li key={category.id}>
                <Link to={`/category/${category.id}`}>{category.name}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="footer-col">
          <h2 className="footer-heading">サイト</h2>
          <ul className="footer-links">
            <li>
              <Link to="/">ホーム</Link>
            </li>
            <li>
              <Link to="/#tools">すべてのツール</Link>
            </li>
            <li>
              <Link to="/pricing">料金プラン</Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="container footer-bottom">
        <p>© {new Date().getFullYear()} Tulyvo（トゥリーヴォ）</p>
        <p>登録不要・ブラウザ内で完結</p>
      </div>
    </footer>
  );
}
