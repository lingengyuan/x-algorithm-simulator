import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from '@/hooks/useI18n';
import { useSimulator } from '@/hooks/useSimulator';
import { LanguageSwitch } from './LanguageSwitch';
import { FileText, Workflow, SlidersHorizontal, History, ArrowUpRight } from 'lucide-react';
import { UPSTREAM_SNAPSHOT } from '@/data/upstreamSnapshot';

export function Header() {
  const { t, isZh } = useTranslation();
  const { isWeightsModified } = useSimulator();
  const { pathname } = useLocation();

  const nav = [
    {
      to: '/',
      text: t('common.rankingSimulator'),
      Icon: Workflow,
      active: pathname === '/' || pathname === '/simulator',
      modified: false,
    },
    {
      to: '/analyzer',
      text: t('common.tweetAnalyzer'),
      Icon: FileText,
      active: pathname === '/analyzer',
      modified: false,
    },
    {
      to: '/weights',
      text: t('common.weightLab'),
      Icon: SlidersHorizontal,
      active: pathname === '/weights',
      modified: isWeightsModified,
    },
    {
      to: '/history',
      text: t('common.history'),
      Icon: History,
      active: pathname === '/history',
      modified: false,
    },
  ];

  return (
    <header className="app-header">
      <Link to="/" className="product-brand" aria-label={t('common.appName')}>
        <svg className="product-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 5h6l16 22h-6L5 5Z" stroke="currentColor" strokeWidth="1.8" />
          <path d="m26 5-8 10M14 19l-8 8" stroke="currentColor" strokeWidth="1.8" />
        </svg>
        <div>
          <div className="product-name">{t('common.appName')}</div>
          <div className="product-subtitle">
            {isZh ? 'For You 推荐流程模拟' : 'For You pipeline simulator'}
          </div>
        </div>
      </Link>
      <nav className="app-nav" aria-label={isZh ? '主导航' : 'Primary'}>
        {nav.map(({ to, text, Icon, active, modified }) => (
          <Link
            key={to}
            to={to}
            aria-current={active ? 'page' : undefined}
            aria-label={modified ? `${text} (${isZh ? '已修改' : 'modified'})` : text}
          >
            <Icon aria-hidden="true" />
            <span>{text}</span>
            {modified && <span className="nav-modified-dot" aria-hidden="true" />}
          </Link>
        ))}
      </nav>
      <div className="header-utilities">
        <a
          className="upstream-link"
          href={`${UPSTREAM_SNAPSHOT.repository}/commit/${UPSTREAM_SNAPSHOT.commit}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>{isZh ? '上游版本' : 'Upstream'}</span>
          <code>{UPSTREAM_SNAPSHOT.shortCommit}</code>
          <ArrowUpRight size={13} aria-hidden="true" />
          <span className="visually-hidden">
            {isZh ? '(在新标签页打开)' : '(opens in new tab)'}
          </span>
        </a>
        <LanguageSwitch />
      </div>
    </header>
  );
}
