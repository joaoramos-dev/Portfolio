import { useT } from '../i18n/index.js'

/** On/off switch for the startup sound (persisted; read before the boot sequence plays it). */
export default function SoundToggle({ enabled, onToggle }) {
  const t = useT()
  return (
    <button type="button" className="sound-toggle" aria-pressed={enabled} aria-label={t('sound.label')} onClick={onToggle}>
      <span aria-hidden="true">{enabled ? t('sound.on') : t('sound.off')}</span>
    </button>
  )
}
