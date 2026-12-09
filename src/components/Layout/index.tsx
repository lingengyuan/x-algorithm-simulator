import { Outlet, useLocation } from 'react-router-dom';
import { usePageTitle, useTranslation } from '@/hooks/useI18n';
import { Header } from './Header';

const ROUTE_TITLES: Record<string, { en: string; zh: string }> = {
  '/': { en: 'For You Simulator', zh: '排序模拟器' },
  '/simulator': { en: 'For You Simulator', zh: '排序模拟器' },
  '/analyzer': { en: 'Post Lab', zh: '发帖测试' },
  '/weights': { en: 'Weight Lab', zh: '权重实验室' },
  '/history': { en: 'History', zh: '历史记录' },
};

export function Layout() {
  const { isZh } = useTranslation();
  const { pathname } = useLocation();
  const routeTitle = ROUTE_TITLES[pathname] ?? { en: 'Page Not Found', zh: '页面未找到' };

  usePageTitle(routeTitle.en, routeTitle.zh);

  return (
    <div className="app-frame">
      <a href="#main-content" className="skip-link visually-hidden">
        {isZh ? '跳到主内容' : 'Skip to main content'}
      </a>
      <Header />
      <main id="main-content" className="app-sheet">
        <Outlet />
      </main>
    </div>
  );
}
