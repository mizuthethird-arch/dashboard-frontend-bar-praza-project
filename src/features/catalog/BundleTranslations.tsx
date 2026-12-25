import { BUNDLE_LANGUAGES, type BundleForm } from './bundle-form'
import type { BundleLocale } from './bundles-api'
import { FIELD, INPUT, NOTE_TEXT } from './ui'

/** The texts of a combo in the other languages of the public site. */
export function BundleTranslations({
  form,
  onChange,
}: {
  form: BundleForm
  onChange: (change: Partial<BundleForm>) => void
}) {
  const setText = (locale: BundleLocale, change: { name?: string; description?: string }) =>
    onChange({ texts: { ...form.texts, [locale]: { ...form.texts[locale], ...change } } })
  const setCourse = (locale: BundleLocale, index: number, name: string) =>
    onChange({
      courses: form.courses.map((course, i) =>
        i === index ? { ...course, names: { ...course.names, [locale]: name } } : course,
      ),
    })

  return (
    <details>
      <summary className="cursor-pointer py-3 [font:var(--text-body)] font-bold">
        Traducciones
      </summary>
      <p className={NOTE_TEXT}>Lo que quede vacío sale en español.</p>
      {BUNDLE_LANGUAGES.map(({ locale, title, name }) => (
        <fieldset key={locale} className="mt-4 flex flex-col gap-3">
          <legend className="[font:var(--text-body)] font-bold">{title}</legend>
          <label className={FIELD}>
            Nombre en {name}
            <input
              className={INPUT}
              lang={locale}
              maxLength={80}
              value={form.texts[locale].name}
              onChange={(event) => setText(locale, { name: event.target.value })}
            />
          </label>
          <label className={FIELD}>
            Descripción en {name}
            <input
              className={INPUT}
              lang={locale}
              maxLength={500}
              value={form.texts[locale].description}
              onChange={(event) => setText(locale, { description: event.target.value })}
            />
          </label>
          {form.courses.map((course, index) => (
            <label key={index} className={FIELD}>
              Plato {index + 1} en {name}
              <input
                className={INPUT}
                lang={locale}
                maxLength={40}
                value={course.names[locale]}
                onChange={(event) => setCourse(locale, index, event.target.value)}
              />
            </label>
          ))}
        </fieldset>
      ))}
    </details>
  )
}
