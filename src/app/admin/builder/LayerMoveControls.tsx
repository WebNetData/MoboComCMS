type Translate = (en: string, fa: string) => string
type Move = (direction: -1 | 1, parent: boolean) => void

function MovePair({ L, label, parent, disabled, move }: {
  L: Translate; label: string; parent: boolean; disabled: boolean; move: Move
}) {
  return <div className="bld-layer-move-actions" role="group" aria-label={label}>
    <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => move(-1, parent)}>
      {parent ? L('Group up', 'گروه به بالا') : L('Move up', 'یک ردیف بالا')}
    </button>
    <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => move(1, parent)}>
      {parent ? L('Group down', 'گروه به پایین') : L('Move down', 'یک ردیف پایین')}
    </button>
  </div>
}

export default function LayerMoveControls({ L, helpId, label, group, bulk, disabled, move, feedback }: {
  L: Translate; helpId: string; label?: string; group?: string; bulk: boolean; disabled: boolean; move: Move; feedback?: { text: string; sequence: number }
}) {
  return <div className="bld-layer-moves">
    <p className="muted text-sm" id={helpId}>
      {bulk ? L('Move checked blocks', 'جابه‌جایی بلوک‌های انتخاب‌شده') : L('Move within the same level', 'جابه‌جایی در همان سطح')}
      {' '}<kbd dir="ltr">Alt + ↑ / ↓</kbd>
    </p>
    {!bulk && <span className="sr-only" id={`${helpId}-parent`}>
      {L('Move the parent group with Alt + Shift + Up or Down.', 'برای جابه‌جایی گروه والد، کلیدهای Alt و Shift را با پیکان بالا یا پایین فشار دهید.')}
    </span>}
    {bulk && <p className="muted">{L('A fully selected group moves as one.', 'اگر همهٔ اعضای گروه را انتخاب کنید، کل گروه جابه‌جا می‌شود.')}</p>}
    {label && <MovePair {...{ L, label, disabled, move }} parent={false} />}
    {group !== undefined && <>
      <p className="muted text-sm">{L('Parent group', 'گروه والد')} {group && <bdi>{group}</bdi>}{' '}
        <kbd dir="ltr">Alt + Shift + ↑ / ↓</kbd>
      </p>
      <MovePair {...{ L, disabled, move }} label={L('Move parent group', 'جابه‌جایی گروه والد')} parent />
    </>}
    <p role="status" aria-atomic="true">{feedback && <span key={feedback.sequence}>{feedback.text}</span>}</p>
  </div>
}
