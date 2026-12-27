// 导出 / 导入 of the 干员调配 overlay (screens/loadout.js): the dialog's state, its actions and the dialog itself.

import { useRef, useState } from '../../../vendor/hooks.module.js';
import { html, Button, Modal } from '../../ui/components.js';
import { data } from '../../data.js';
import { skinsStore, SKINS_KEY, setSkins } from '../../ui/skins.js';
import {
  serializeExport, encodeLoadoutCode, expandLoadoutCode, parseImport, LOADOUT_IMPORT_MAX_BYTES,
} from '../../ui/loadoutModel.js';
import { loadoutStore, applyLoadoutEntries, applyOwnershipImport, applyDiyImport } from '../../ui/loadoutSync.js';
import { serializeOwnership, parseOwnershipImport, OWNERSHIP_IMPORT_MAX_BYTES } from '../../ui/ownershipModel.js';
import { diyData } from '../diy.js';
import { serializeDiy, parseDiyImport, DIY_IMPORT_MAX_BYTES } from '../../ui/diyModel.js';
import { cultivationCharIds } from '../../../../shared/protocol.js';
import { t, tParts } from '../../../../shared/i18n.js';
import { copyText } from '../../ui/clipboard.js';
import { toast } from '../../ui/toasts.js';
import { downloadText, readFileText, exportFilename } from '../../util.js';
import { importRefusal, loadoutOpsImportRefusal } from './gameData.js';

/** @import { DataJson } from '../../data.js' */
/** @typedef {{ mode: 'export' | 'import', kind: string, text: string, file?: string }} IoDialog the 导出 / 导入 dialog (`kind`: its tab) */

// ---- export / import (干员调配 presets) -----------------------------------------------------------------------------
//
// The payload is the versioned envelope of ui/loadoutModel.js (exportPayload / parseImport): a downloaded file and a
// pasted string are the SAME object, so 导出 and 导入 both funnel through applyLoadoutEntries
// (sanitise → persist → room.loadout). The 干员调配 export box shows (and 复制 copies) its one-line code
// (encodeLoadoutCode), 下载文件 saves the JSON; 导入 reads either (expandLoadoutCode → parseImport). The skin choice
// (ui/skins.js, not per season) travels with it. The dialog is a shared Modal rendered next to the overlay, not inside it.

/**
 * The 导出 / 导入 dialog of the overlay: `openExport` / `openImport` open it for the tab on screen, `ioDialog` is the
 * dialog (null while closed). The counts are the tabs' own, for the dialog's hint.
 * @param {{ tab: string, ready: boolean, getChess: (id: string) => DataJson, nChanged: number, nNotOwned: number, nDiy: number }} props
 */
export function useLoadoutIo({ tab, ready, getChess, nChanged, nNotOwned, nDiy }) {
  const fileRef = useRef(/** @type {HTMLInputElement | null} */ (null));                            // hidden <input type=file> of the 导入 dialog
  const [io, setIo] = useState(/** @type {IoDialog | null} */ (null));                      // 导出 / 导入 dialog: { mode, text } | null

  // 导出 / 导入 the loadout (or, on the 干员持有 tab, the not-owned list) as the versioned payload (a downloaded file,
  // the clipboard, or the textarea); `io.kind` says which
  const ioText = io?.text ?? '';
  const ioOwn = io?.kind === 'ownership';
  const ioDiy = io?.kind === 'diy';
  const openExport = async () => {
    if (tab === 'ownership') { setIo({ mode: 'export', kind: 'ownership', text: serializeOwnership(loadoutStore.get().notOwned) }); return; }
    if (tab === 'diy') { setIo({ mode: 'export', kind: 'diy', text: serializeDiy(loadoutStore.get().diy) }); return; }
    // the box shows the one-line code, 下载文件 saves the JSON envelope (`file`)
    const { entries, ops } = loadoutStore.get();
    const skins = skinsStore.get()[SKINS_KEY] || {};
    const file = serializeExport(entries, { ops, skins });
    let code = file;
    try { code = await encodeLoadoutCode(entries, { ops, skins }); } catch { /* the JSON is importable too */ }
    setIo({ mode: 'export', kind: 'loadout', text: code, file });
  };
  const openImport = () => setIo({ mode: 'import', kind: tab, text: '' });
  const ioCopy = async () => {
    const ok = await copyText(ioText);
    toast(ok ? t('已复制到剪贴板') : t('复制失败，请在文本框中手动全选复制'), ok ? 'success' : 'warn');
  };
  const ioDownload = () => downloadText(exportFilename(ioOwn ? 'ownership' : ioDiy ? 'diy' : 'loadout'), io?.file ?? ioText);
  const ioPick = () => fileRef.current?.click();
  /** @param {{ currentTarget: HTMLInputElement }} e */
  const ioFile = async (e) => {
    const f = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = ''; // picking the same file twice must fire again
    if (!f) return;
    // refuse a huge pick before reading it into memory (a real payload is a few KB)
    if (ioDiy && f.size > DIY_IMPORT_MAX_BYTES) { toast(t('文件过大，请选择「导出」下载的自选编队文件'), 'error'); return; }
    if (f.size > (ioOwn ? OWNERSHIP_IMPORT_MAX_BYTES : LOADOUT_IMPORT_MAX_BYTES)) { toast(ioOwn ? t('文件过大，请选择「导出」下载的干员持有文件') : t('文件过大，请选择「导出」下载的调配文件'), 'error'); return; }
    try { setIo({ .../** @type {IoDialog} */ (io), mode: 'import', text: await readFileText(f) }); } catch { toast(t('读取文件失败'), 'error'); }
  };
  const ioApply = async () => {
    // an import before chess.json is loaded, or when it never arrived, would sanitise every entry away — refuse instead
    // of wiping the loadout
    if (!io) return; // the dialog's 导入 only shows while it is open
    const refused = importRefusal(io.kind, ready);
    if (refused) { toast(refused.text, refused.tone); return; }
    if (ioDiy) {
      const r = parseDiyImport(ioText);
      if (!r.ok) { toast(t('导入失败：{error}', { error: t(r.error, r.params) }), 'error'); return; }
      const { applied, dropped } = applyDiyImport(r.picks, diyData(), loadoutStore.get().diyKitted || []);
      setIo(null);
      toast(applied ? t('已导入 {n} 个自选名额', { n: applied }) + (dropped ? t('（另有 {n} 项不可用，未导入）', { n: dropped }) : '') : t('已导入：全部名额为空'), dropped ? 'warn' : 'success');
      return;
    }
    if (ioOwn) {
      const r = parseOwnershipImport(ioText);
      if (!r.ok) { toast(t('导入失败：{error}', { error: r.error }), 'error'); return; }
      const { applied, dropped } = applyOwnershipImport(r.notOwned, getChess);
      setIo(null);
      toast(applied ? (dropped ? t('已导入：{applied} 名干员未持有（另有 {dropped} 项无效，未导入）', { applied, dropped }) : t('已导入：{applied} 名干员未持有', { applied }))
        : t('已导入：全部持有'), dropped ? 'warn' : 'success');
      return;
    }
    const res = parseImport(await expandLoadoutCode(ioText));
    if (!res.ok) { toast(t('导入失败：{error}', { error: res.error }), 'error'); return; }
    // ops replaces 潜能 / 练度, including 自选 operators that only backups.json names: missing data used to drop them and
    // still save, clearing a 练度 the file did not mean to erase (upstream PR #538)
    const opsRefused = loadoutOpsImportRefusal(res.ops, ready);
    if (opsRefused) { toast(opsRefused.text, opsRefused.tone); return; }
    // 0.2.2: a payload with `ops` replaces the 潜能 / 练度 too (an older export leaves them alone)
    const opIds = res.ops ? cultivationCharIds(data.get('chess'), data.get('backups')) : null;
    const r = applyLoadoutEntries(res.entries, getChess, res.ops ? { ops: res.ops, isOperator: (id) => /** @type {Set<string>} */ (opIds).has(id) } : {});
    const { applied, dropped } = r;
    const nOps = r.ops ?? 0;
    const nSkins = res.skins ? Object.keys(res.skins).length : 0;
    // nothing survived sanitising (unknown chess, or every choice already the default): keep the current loadout
    if (!applied && !nOps && !nSkins) { toast(t('导入失败：这份数据在当前版本没有可用的调配，未做任何改动'), 'error'); return; }
    // a payload with `skins` replaces the skin choice (an older export leaves it alone), like `ops`
    if (res.skins) setSkins(res.skins);
    setIo(null);
    toast(!applied && !nOps ? t('已导入 {n} 名干员的皮肤', { n: nSkins })
      : !applied ? t('已导入 {n} 名干员的潜能与练度', { n: nOps })
      : dropped ? t('已导入 {applied} 名干员（另有 {dropped} 项未导入）', { applied, dropped })
        : t('已导入 {applied} 名干员的调配', { applied }), dropped ? 'warn' : 'success');
  };

  const ioDialog = io ? html`<${Modal} open=${true} onClose=${() => setIo(null)}
      title=${ioDiy ? t(io.mode === 'export' ? '导出自选编队' : '导入自选编队')
        : io.mode === 'export' ? (ioOwn ? t('导出干员持有') : t('导出干员调配')) : (ioOwn ? t('导入干员持有') : t('导入干员调配'))}
      micro=${ioOwn ? 'OPERATOR ROSTER' : ioDiy ? 'SELF-SELECT SQUAD' : 'OPERATOR LOADOUT'}
      actions=${io.mode === 'export'
        ? html`<${Button} variant="ghost" onClick=${() => setIo(null)}>${t('关闭')}<//>
            <${Button} variant="secondary" icon="copy" data-testid="loadout-io-copy" onClick=${ioCopy}>${t('复制')}<//>
            <${Button} variant="primary" data-testid="loadout-io-download" onClick=${ioDownload}>${t('下载文件')}<//>`
        : html`<${Button} variant="ghost" onClick=${() => setIo(null)}>${t('取消')}<//>
            <${Button} variant="secondary" data-testid="loadout-io-pick" onClick=${ioPick}>${t('选择文件')}<//>
            <${Button} variant="primary" icon="check" data-testid="loadout-io-apply" disabled=${!ioText.trim() || !ready} onClick=${ioApply}>${t('导入')}<//>`}>
      <p class="lo-io__hint">${ioDiy
        ? (io.mode === 'export'
          ? t('共 {n} 个自选名额已选择。复制或下载这份数据，即可在别的设备或浏览器上导入。', { n: nDiy })
          : t('把导出的自选编队数据粘贴到下方，或点「选择文件」。导入会覆盖当前的自选编队。'))
        : ioOwn
        ? (io.mode === 'export'
          ? html`${tParts('共 {n} 名干员未持有。复制或下载这份数据，即可在别的设备或浏览器上导入。', { n: html`<b class="num">${nNotOwned}</b>`, count: nNotOwned })}`
          : html`${tParts('把导出的干员持有数据粘贴到下方，或点「选择文件」。导入会{overwrite}当前的干员持有设置。', { overwrite: html`<strong>${t('覆盖')}</strong>` })}`)
        : io.mode === 'export'
          ? html`${tParts('共 {n} 名干员已调整。复制或下载这份数据，即可在别的设备或浏览器上导入。', { n: html`<b class="num">${nChanged}</b>`, count: nChanged })}`
          : html`${t('把导出的内容粘贴到下方，或点「选择文件」。')}${nChanged ? html`${tParts('导入会{overwrite}当前的 {nChanged} 名干员调配。', { overwrite: html`<strong>${t('覆盖')}</strong>`, nChanged })}` : null}`}</p>
      <textarea class="lo-io__text" data-testid="loadout-io-text" spellcheck=${false} readOnly=${io.mode === 'export'} value=${ioText}
        placeholder=${io.mode === 'export' ? '' : ioDiy ? t('在此粘贴导出的自选编队内容…') : ioOwn ? t('在此粘贴导出的干员持有内容…') : t('在此粘贴导出的调配内容…')}
        onInput=${(/** @type {{ currentTarget: HTMLTextAreaElement }} */ e) => setIo({ ...io, text: e.currentTarget.value })}></textarea>
      <input type="file" accept=".json,application/json,text/plain" class="lo-io__file" ref=${fileRef} onChange=${ioFile} />
    <//>` : null;

  return { openExport, openImport, ioDialog };
}
