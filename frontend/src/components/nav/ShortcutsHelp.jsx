import React from 'react';
import { Modal, Button } from '../ui';
import { shortcutList, isMacLike } from '../../lib/shortcuts.mjs';

function platform() {
  try {
    return navigator.userAgentData?.platform || navigator.platform || '';
  } catch {
    return '';
  }
}

export const isMac = () => isMacLike(platform());

export default function ShortcutsHelp({ open, onClose, role }) {
  if (!open) return null;
  const list = shortcutList(role, isMac());
  const groups = [...new Set(list.map((s) => s.group))];
  return (
    <Modal
      title="Raccourcis clavier"
      description="Les raccourcis à une lettre ne fonctionnent pas pendant la saisie dans un champ."
      onClose={onClose}
      closeOnBackdrop
      size="md"
      footer={<Button variant="secondary" onClick={onClose}>Fermer</Button>}
    >
      <div className="space-y-5">
        {groups.map((group) => (
          <section key={group} aria-label={group}>
            <h3 className="text-sm font-semibold text-fg-muted mb-2">{group}</h3>
            <dl className="divide-y divide-line">
              {list.filter((s) => s.group === group).map((s) => (
                <div key={s.label} className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-fg">{s.label}</dt>
                  <dd className="flex items-center gap-1 shrink-0">
                    {s.keys.map((key, i) => (
                      <React.Fragment key={i}>
                        {i > 0 && s.then && <span className="text-fg-muted text-sm">puis</span>}
                        <kbd className="inline-flex items-center justify-center min-w-[1.75rem] px-2 py-0.5 rounded border border-line-strong bg-surface-muted text-sm font-sans text-fg">{key}</kbd>
                      </React.Fragment>
                    ))}
                    {s.alt && <span className="text-fg-muted text-sm px-1">ou</span>}
                    {s.alt?.map((key) => (
                      <kbd key={key} className="inline-flex items-center justify-center min-w-[1.75rem] px-2 py-0.5 rounded border border-line-strong bg-surface-muted text-sm font-sans text-fg">{key}</kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
