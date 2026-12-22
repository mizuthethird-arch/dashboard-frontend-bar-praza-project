/** The choices made for a dish, one line each. */
export function ModifierNames({ modifiers }: { modifiers: { name: string }[] | undefined }) {
  return modifiers?.map((modifier, index) => (
    <small key={index} className="block [font:var(--text-small)]">
      {`+ ${modifier.name}`}
    </small>
  ))
}
