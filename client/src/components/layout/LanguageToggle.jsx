import { useTranslation } from "react-i18next";

function LanguageToggle() {
  const { i18n, t } = useTranslation();

  return (
    <button
      type="button"
      className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper"
      aria-label={t("common.language")}
      onClick={() => i18n.changeLanguage(i18n.language === "en" ? "hi" : "en")}
    >
      {t("common.language")}
    </button>
  );
}

export default LanguageToggle;
