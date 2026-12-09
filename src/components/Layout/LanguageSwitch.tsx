import { useTranslation } from '@/hooks/useI18n';
import { Button } from '@/components/ui/button';
import { Globe } from 'lucide-react';

export function LanguageSwitch() {
  const { isZh, toggleLanguage } = useTranslation();

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleLanguage}
      aria-label={isZh ? 'Switch to English' : '切换到中文'}
      className="gap-2"
    >
      <Globe className="w-4 h-4" aria-hidden="true" />
      <span className="text-xs">{isZh ? 'EN' : '中文'}</span>
    </Button>
  );
}
