import { getAvailableLocales, useI18n, type LocaleCode } from "../i18n";
import { Dropdown, type DropdownOption } from "./Dropdown";

export function LanguageSwitcher(): React.JSX.Element {
  const { locale, setLocale, t } = useI18n();
  const options: readonly DropdownOption[] = getAvailableLocales().map((item) => ({
    id: item.code,
    label: item.nativeName,
    tag: item.code.toUpperCase()
  }));

  return (
    <div className="fm-lang-switcher" aria-label={t("language.switcherAriaLabel")}>
      <Dropdown
        label={t("language.label")}
        selectedId={locale}
        options={options}
        onSelect={(id) => setLocale(id as LocaleCode)}
      />
    </div>
  );
}
