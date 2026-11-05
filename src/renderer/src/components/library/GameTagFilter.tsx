import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ListFilter, X } from 'lucide-react';

import type { ReinaTag } from '../../../../shared/reina';
import { TagChips } from '../../features/reina/TagChips';
import { useDialogFocus } from '../../hooks/useDialogFocus';

interface GameTagFilterProps {
  tags: ReinaTag[];
  selected: string[];
  loading: boolean;
  error: string | null;
  onApply: (keys: string[]) => void;
  onRetry: () => void;
}

export function GameTagFilter(props: GameTagFilterProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogContainer = triggerRef.current?.closest('.app-shell') ?? document.body;

  return (
    <>
      <button
        className="button button--ghost game-shelf__filter"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <ListFilter size={16} aria-hidden="true" />
        筛选游戏{props.selected.length > 0 && `（${props.selected.length}）`}
      </button>
      {open && createPortal(<GameTagFilterDialog {...props} onClose={() => setOpen(false)} />, dialogContainer)}
    </>
  );
}

function GameTagFilterDialog({
  tags, selected, loading, error, onApply, onRetry, onClose,
}: GameTagFilterProps & { onClose: () => void }) {
  const [draft, setDraft] = useState(() => [...selected]);
  const dialogRef = useDialogFocus(onClose);

  function toggleTag(key: string) {
    setDraft(previous => previous.includes(key)
      ? previous.filter(item => item !== key)
      : [...previous, key]);
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="settings-panel game-tag-filter-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-tag-filter-title"
        tabIndex={-1}
        ref={dialogRef}
      >
        <header className="settings-panel__header">
          <h2 id="game-tag-filter-title">筛选游戏</h2>
          <button className="icon-button" type="button" aria-label="关闭筛选" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="settings-panel__body" aria-busy={loading}>
          {error && <p role="alert">{error} <button className="button button--ghost" type="button" onClick={onRetry}>重试</button></p>}
          {loading ? (
            <p className="loading-state" role="status"><span className="loading-state__spinner" />正在加载标签…</p>
          ) : tags.length > 0 ? (
            <TagChips tags={tags} selected={draft} onToggle={toggleTag} onClear={() => setDraft([])} />
          ) : (
            <div className="game-tag-filter-dialog__empty">
              <p>暂无可用标签</p>
              {draft.length > 0 && <button className="button button--ghost" type="button" onClick={() => setDraft([])}>清空筛选</button>}
            </div>
          )}
        </div>
        <footer className="settings-panel__footer">
          <button className="button button--ghost" type="button" onClick={onClose}>取消</button>
          <button className="button button--primary" type="button" disabled={loading} onClick={() => { onApply(draft); onClose(); }}>
            确定筛选
          </button>
        </footer>
      </section>
    </div>
  );
}
