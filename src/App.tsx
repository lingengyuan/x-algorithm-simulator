import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { I18nProvider, useTranslation } from '@/hooks/useI18n';
import { SimulatorProvider } from '@/hooks/useSimulator';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Layout } from '@/components/Layout';

const RankingSimulator = lazy(() =>
  import('@/components/RankingSimulator').then((m) => ({ default: m.RankingSimulator }))
);
const TweetAnalyzer = lazy(() =>
  import('@/components/TweetAnalyzer').then((m) => ({ default: m.TweetAnalyzer }))
);
const WeightLab = lazy(() =>
  import('@/components/WeightLab').then((m) => ({ default: m.WeightLab }))
);
const HistoryList = lazy(() =>
  import('@/components/History/HistoryList').then((m) => ({ default: m.HistoryList }))
);

function RouteLoading() {
  const { t } = useTranslation();
  return (
    <div className="route-loading">
      <span className="route-loading-spinner" aria-hidden="true" />
      <span>{t('common.loading')}</span>
    </div>
  );
}

function NotFound() {
  const { t, isZh } = useTranslation();
  return (
    <div className="not-found-panel">
      <p className="not-found-code">404</p>
      <h1>{isZh ? '页面未找到' : 'Page not found'}</h1>
      <p>
        {isZh
          ? '你访问的路径不存在，或已被移动到新的工作台入口。'
          : 'The page you requested does not exist or has moved.'}
      </p>
      <Link to="/" className="button button-primary">
        {isZh ? `返回${t('common.rankingSimulator')}` : `Back to ${t('common.rankingSimulator')}`}
      </Link>
    </div>
  );
}

function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route
            index
            element={
              <ErrorBoundary>
                <RankingSimulator />
              </ErrorBoundary>
            }
          />
          <Route
            path="simulator"
            element={
              <ErrorBoundary>
                <RankingSimulator />
              </ErrorBoundary>
            }
          />
          <Route
            path="analyzer"
            element={
              <ErrorBoundary>
                <TweetAnalyzer />
              </ErrorBoundary>
            }
          />
          <Route
            path="weights"
            element={
              <ErrorBoundary>
                <WeightLab />
              </ErrorBoundary>
            }
          />
          <Route
            path="history"
            element={
              <ErrorBoundary>
                <HistoryList />
              </ErrorBoundary>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <SimulatorProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </SimulatorProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}

export default App;
