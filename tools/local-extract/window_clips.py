#!/usr/bin/env python3
"""The motion of the hand-made battle windows (js/ui/phaseArt.js, js/ui/battleArt.js) from the official windows' own animation
clips: writes public/css/window-clips.css (docs/rules/ui.md 「공식 창이 뜨고 닫히는 모습」).

  .venv-extract/bin/python -I tools/local-extract/window_clips.py [--client <Arknights_Data>] [--check]

WINDOWS below says which clips each window plays, when, and which of our elements stands for which node of the prefab. The
key times, values and curves are read from the clips: a key segment is a cubic Hermite in linear time, which CSS writes
exactly as cubic-bezier(1/3, y1, 2/3, y2); where two channels of one property move on different curves the segment is
sampled at 60 frames a second. A value is written relative to the window's shown pose (`peak`), because our boxes are
laid out in that pose:
  x y → translate    s → scale    w h → width / height with the margin that keeps the pivot    cg a → opacity
  rgb → a colour property, or `filter: brightness` on a picture    fill → clip-path (an Image filled from its left)
A window with 'loop' is a clip its AnimationWrapper repeats (the figures' emoji loops): its rules run without end.
--check compares the file with what the clips give and writes nothing."""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import client_path  # noqa: E402

client_path.ensure_extract_env()
import aklz4  # noqa: E402,F401
import UnityPy  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/css/window-clips.css'
BUNDLE = 'ui/autochess/[uc]autochessbattle.ab'
FPS = 60
EASE = 'cubic-bezier(.333, 0, .667, 1)'

CROSS = ['cross_left_01', 'cross_left_02', 'cross_right_02', 'cross_right_01']


def left_panel(p, base, emoji):
    """The bracket panel the round start, the battle end and 联防 share: four corner marks, two brackets, the figure, two captions."""
    rows = [(f'{p} > :nth-child({k + 1})', f'{base}/{c}', 'x y a') for k, c in enumerate(CROSS)]
    rows += [(f'{p} > :nth-child(5)', f'{base}/frame_left', 'x h'), (f'{p} > :nth-child(6)', f'{base}/frame_right', 'x h'),
             (emoji, f'{base}/emoji', 'w h'), (f'{p} > :nth-child(8)', f'{base}/text_01', 'w a'), (f'{p} > :nth-child(9)', f'{base}/text_02', 'a')]
    return rows


DOTS = [.6, 1, .2, .6, .4, 1]  # the 2 × 3 read-out dots' own alpha


def result(cls, clip, panel):
    b = '.prb__'
    return {
        'root': cls, 'dialog': 'round_result_dialog', 'clips': [(clip, 0)], 'peak': 1.5, 'map': [
            ('', panel, 'cg'), (f'{b}bg', f'{panel}/bg', 'h'),
            *[(f'{b}blanks > :nth-child({k + 1})', f'{panel}/bg/panel_blank/blank_0{k + 1}', 'cg', {'base': a}) for k, a in enumerate(DOTS)],
            *left_panel(f'{b}left', f'{panel}/panel_left', f'{b}emoji'),
            (f'{b}right', f'{panel}/panel_right', 'y'), (f'{b}desctext', f'{panel}/panel_right/mask_desc/text_desc', 'y'),
            (f'{b}tile', f'{panel}/mask_tile/color', 'a', {'abs': 1})]}


BOSS_DEC = [('.bbp__dec', 'group_dec_back', 'cg w h'),
            ('.bbp__upper1', 'group_dec_back/dese_upper_01', 'rgb', {'rgb': 'background-color'}),
            ('.bbp__upper2', 'group_dec_back/dese_upper_02', 'rgb', {'rgb': 'background-color'}),
            ('.bbp__lower:not(.is-r) > i', 'group_dec_back/dese_lower/left_doc/img_doc', 'rgb', {'rgb': 'background-color'}),
            ('.bbp__lower.is-r > i', 'group_dec_back/dese_lower/right_doc/img_doc', 'rgb', {'rgb': 'background-color'})]


def boss_nums(left, right, zero=1):
    """The small numbers; left, right, zero: the opacity they stand at."""
    return [('.bbp__num.is-l', 'group_dec_back/dec_num_left', 'x cg', {'base': left}), ('.bbp__num.is-r', 'group_dec_back/dec_num_right', 'x cg', {'base': right}),
            ('.bbp__num0.is-1', 'group_main/num_00', 'a', {'base': zero})]


def team(n, group, only=None):
    """A column of n players of the co-op opening: their cards and their blood lines."""
    out, p = [], f'.bbp__col.is-{n}'
    for k in [only] if only else range(1, n + 1):
        line = f'{group}/blood_line/blood_line_0{k}'
        out += [(f'{p} .bbp__member.is-{k}', f'{group}/panel_mumber_0{k}', 'cg y'), (f'{p} .bbp__blood.is-{k}', line, 'cg y'),
                (f'{p} .bbp__blood.is-{k} .bbp__bdot', f'{line}/dot_01', 'rgb', {'rgb': 'background-color'})]
    return out


def boss_docs():
    out = []
    for s, n in (('l', 'left_doc'), ('r', 'right_doc')):
        d = f'.bbp__doc.is-{s}'
        out += [(d, f'group_main/{n}', 'cg'), (d, f'group_main/{n}/line', 'w'),
                (f'{d} .bbp__dblank', f'group_main/{n}/line/blank', 'h a'), (f'{d} .bbp__dframe', f'group_main/{n}/line/frame', 'h')]
    return out


def boss(kind, dialog, clip, extra):
    return {'root': f'.bbp.is-{kind}', 'dialog': dialog, 'clips': [(clip, 0)], 'peak': 2.36, 'map': [
        ('', '', 'cg'), ('.bbp__mask', 'bg_mask', 'h s'), *BOSS_DEC, ('.bbp__rings', 'group_round/round_02', 'cg s'),
        ('.bbp__main', 'group_main', 'cg'), ('.bbp__frame:not(.is-r)', 'group_main/frame_left', 'x h a'), ('.bbp__frame.is-r', 'group_main/frame_right', 'x h a'),
        *boss_docs(), ('.bbp__shadow', 'panel_desc/shadow', 'a'), ('.bbp__small', 'panel_desc/text_title', 'a'),
        ('.bbp__big', 'panel_desc/text_desc', 'y a s'), ('.bbp__screen', 'full_line_mask', 'h'), *extra]}


def info(sel, node):
    """The leader's portrait disc: it pops in, the 「cleared」 stamp slides on behind its light."""
    return [(sel, node, 'cg'), (sel, f'{node}/bg', 'cg s'), (f'{sel} .bse__clear', f'{node}/clear', 'x a'),
            (f'{sel} .bse__sweep', f'{node}/desc_02', 'x w a', {'abs': 1, 'rest': {'x': 52.3, 'w': 50.2}}), (f'{sel} .bse__sheen', f'{node}/desc_03', 'a', {'abs': 1})]


def ending(cls, dialog, clip, peak, extra):
    return {'root': f'.bse.is-{cls}', 'dialog': dialog, 'clips': [(clip, 0)], 'peak': peak, 'map': [
        ('', '', 'cg'), ('.bse__mask', 'bg_mask', 'h s'), ('.bse__screen', 'full_line_mask', 'h'), *extra]}


LINKS = [r for k in range(1, 6) for r in (
    (f'.bse__link:nth-child({k})', f'group_main/group_link_desc/link_0{k}', 'x y h cg', {'abs': 1}),
    (f'.bse__link:nth-child({k}) .is-1', f'group_main/group_link_desc/link_0{k}/desc_1', 'y'))]
DEAD = [('', '', 'cg'), ('.bsd__mask', 'bg_mask', 'h s'), ('.bsd__cross', 'dec_cross', 'w h a rgb', {'abs': 1, 'rgb': 'color'}), ('.bsd__main', 'group_main', 'cg x'),
        ('.bsd__text', 'group_main/text_desc', 'x'), ('.bse__screen', 'full_line_mask', 'h'),
        ('.bsd__btn.is-cont', 'btn_continue', 'cg y'), ('.bsd__btn.is-end', 'btn_end', 'cg y'),
        ('.bse__flash', 'full_line_mask', 'h'), ('.bse__flood', 'full_line_mask/img_add', 'a', {'abs': 1})]
ROUND = [('', 'container', 'cg'), ('.parb__bg', 'container/bg', 'h a'), ('.parb__line', 'container/bg/line', 'a'),
         *left_panel('.parb__left', 'container/panel_left', '.parb__emoji'),
         ('.parb__box:not(.is-money)', 'container/panel_round', 'cg'), ('.parb__box.is-money', 'container/panel_sources', 'cg'),
         ('.parb__box::before', 'container/panel_round/bg', 'h'),
         ('.parb__remain', 'container/round_countdown', 'y cg'), ('.parb__remain::before', 'container/round_countdown/bg', 'w x', {'size': 'scale'}),
         ('.parb__mask', 'container/round_countdown/mask', 'x w'),
         *[(f'.parb__light.is-{k}', f'container/round_countdown/light_{k}', 'w a', {'abs': 1}) for k in (1, 2)]]


def lines(sel, node):
    """The two light lines that run out from the middle: gone at rest, so they are laid out where they end."""
    return [(f'{sel}.is-{s[0]}', f'{node}/line_{s}', 'x w rgb a', {'abs': 1, 'rgb': 'background-color', 'rest': {'x': x, 'w': 19.2}}) for s, x in (('left', -486.715), ('right', 486.715))]


def read_outs(p, dec):
    return [*[(f'{p}up{k}', f'{dec}/dese_upper_0{k}', 'rgb', {'rgb': 'background-color'}) for k in (1, 2)], (f'{p}lower', f'{dec}/dese_lower', 'rgb', {'rgb': 'color'})]


DEC = 'group_dec_back'
# the plate's read-outs of the endings, the check on the beaten leader and the cross round it
BACK = [('.bse__dec', DEC, 'cg w h'), *[(f'.bse__side.is-{s[0]}', f'{DEC}/side_line_{s}', 'x w a') for s in ('left', 'right')],
        *[(f'.bse__num.is-{s[0]}', f'{DEC}/dec_num_{s}', 'x a') for s in ('left', 'right')],
        ('.bse__disc', 'group_main', 'cg'), ('.bse__disc', 'group_main/dec_right_bg', 'w h a rgb', {'rgb': 'background-color'}),
        ('.bse__check', 'group_main', 'cg'), ('.bse__check', 'group_main/dec_right', 'a'),
        ('.bse__cross', 'dec_cross', 'w h a rgb', {'abs': 1, 'rgb': 'color'}),
        ('.bse__flash', 'full_line_mask', 'h'), *lines('.bse__line', 'full_line_mask')]
ROUND_FIG = 'container/panel_left/emoji/main/stencil_emoji'
MIDDLE = 'group_team/panel_middle'

WINDOWS = {
    # round_start_dialog: its in clip, `_normalWaitTime` 1 s, its out clip
    'rs': {'root': '.parb.is-start', 'dialog': 'round_start_dialog', 'clips': [('round_start_dialog_in', 0)], 'peak': 9, 'map': [
        *ROUND, ('.parb__round:not(.is-before)', 'container/panel_round/text_round', 'cg y s'),
        ('.parb__round.is-before', 'container/panel_round/text_round_before', 'cg y s', {'abs': 1, 'rest': {'y': 'container/panel_round/text_round', 's': 1}}),
        ('.parb__plus', 'container/panel_sources/group_sources/plus', 'x a'), ('.parb__gold', 'container/panel_sources/group_sources/icon', 'x'),
        ('.parb__count', 'container/panel_sources/group_sources/text_num', 'a')]},
    'ro': {'root': '.parb.is-start.is-leaving', 'dialog': 'round_start_dialog', 'clips': [('round_start_dialog_out', 0)], 'peak': 0, 'map': ROUND},
    'rl': {'root': '.parb.is-start', 'dialog': 'round_start_dialog', 'clips': [('round_start_dialog_emoji_loop', 0)], 'peak': 0, 'loop': True, 'map': [
        *[(f'.parb__blank.is-{k}', f'container/panel_left/emoji/blank_0{k}', 'y') for k in range(1, 6)],
        ('.parb__clip', f'{ROUND_FIG}/book_mask', 'y'), ('.parb__head', f'{ROUND_FIG}/head', 'y')]},
    # round_result_dialog: one clip a state
    'rp': result('.prb.is-perfect', 'round_result_dialog_perfect', 'panel_perfect'),
    'rm': result('.prb.is-miss', 'round_result_dialog_miss', 'panel_miss'),
    'pl': {'root': '.prb.is-perfect', 'dialog': 'round_result_dialog', 'clips': [('round_result_dialog_perfect_emoji_loop', 0)], 'peak': 0, 'loop': True, 'map': [
        ('.prb__sword', 'panel_perfect/panel_left/emoji/sword', 'y'),
        *[(f'.prb__spark.is-{k}', f'panel_perfect/panel_left/emoji/line_0{k}', 'h', {'rest': {'h': 16.55}}) for k in (1, 2, 3)]]},
    'ml': {'root': '.prb.is-miss', 'dialog': 'round_result_dialog', 'clips': [('round_result_dialog_miss_emoji_loop', 0)], 'peak': 0, 'loop': True, 'map': [
        ('.prb__head', 'panel_miss/panel_left/emoji/head', 'y'), ('.prb__sword', 'panel_miss/panel_left/emoji/sword', 'y')]},
    'hl': {'root': '.bhelp', 'dialog': 'help_battle_dialog', 'clips': [('help_battle_dialog_emoji_loop', 0)], 'peak': 0, 'loop': True, 'map': [
        ('.bhelp__fig.is-1', 'container/panel_left/emoji/left', 'h'), ('.bhelp__fig.is-2', 'container/panel_left/emoji/right', 'h')]},
    'hb': {'root': '.bhelp', 'dialog': 'help_battle_dialog', 'clips': [('help_battle_dialog', 0)], 'peak': 1.5, 'map': [
        ('', 'container', 'cg'), ('.bhelp__bg', 'container/bg', 'h'),
        *[(f'.bhelp__blanks > :nth-child({k + 1})', f'container/bg/panel_blank/blank_0{k + 1}', 'cg', {'base': a}) for k, a in enumerate(DOTS)],
        *[(f'.bhelp__arrow:nth-child({k + 1})', f'container/bg/panel_arrow/arrow_0{k + 1}', 'x cg', {'base': a, 'peak': .69}) for k, a in enumerate([.4, 1, .4, .2])],
        *left_panel('.bhelp__left', 'container/panel_left', '.bhelp__emoji'), ('.bhelp__right', 'container/panel_right', 'x')]},
    'gs': {'root': '.bgs', 'dialog': 'game_start_dialog', 'clips': [('game_start_dialog_show', 0)], 'peak': 1.5, 'map': [
        ('', 'container', 'cg'), ('.bgs__bg', 'container/bg', 'a h s'), ('.bgs__tile', 'container/tile_mask', 'cg', {'base': .12}),
        ('.bgs__group', 'container/group_doc', 'cg'),
        *[(f'.bgs__group > :nth-child({k + 1})', f'container/group_doc/panel_doc/doc_text_{n}', 'a') for k, n in enumerate(['01', '01_01', '01_02', '02', '03', '04', '05'])],
        *[(f'.bgs__blanks > :nth-child({k + 1})', f'container/group_doc/panel_blank/blank_0{k + 1}', 'cg', {'base': a}) for k, a in enumerate(DOTS)],
        ('.bgs__cross', 'container/group_doc/panel_title/cross', 'a x s'), ('.bgs__rtile', 'container/group_doc/panel_title/round_tile', 'a x s'),
        ('.bgs__round:not(.is-2)', 'container/group_doc/panel_title/round_01', 'a x s'), ('.bgs__round.is-2', 'container/group_doc/panel_title/round_02', 'a x s'),
        ('.bgs__frame:not(.is-r)', 'container/frame_left', 'h x a'), ('.bgs__frame.is-r', 'container/frame_right', 'h x a'),
        ('.bgs__mask', 'container/text_mask', 'w cg')]},
    'bs': boss('single', 'single_boss_prepare_dialog', 'panel_single_boss_start_in', [
        ('.bbp__plate', 'bg_mask/bg', 'y s rgb', {'rgb': 'brightness'}), ('.bbp__icon', 'group_main/icon_boss_large', 'cg s'),
        ('.bbp__info', 'boss_info', 'cg'), ('.bbp__infobody', 'boss_info/bg', 'cg s'), ('.bbp__infoshade', 'boss_info/shadow', 'a'), *boss_nums(.4, 1)]),
    'bh': boss('hidden', 'hidden_boss_prepare_dialog', 'panel_boss_sp_start_in', [
        ('.bbp__plate:not(.is-sp)', 'bg_mask/bg', 'y s act', {'abs': 1}), ('.bbp__plate.is-sp', 'bg_mask/bg_sp', 'act'), ('.bbp__icon', 'group_main/icon_boss_large', 'cg act s', {'abs': 1}),
        ('.bbp__spicon', 'group_main/icon_boss_sp', 'rgb', {'rgb': 'brightness'}),
        ('.bbp__info', 'boss_info_sp', 'cg'), ('.bbp__infobody', 'boss_info_sp/bg', 'cg s'), ('.bbp__infoshade', 'boss_info_sp/shadow', 'a'),
        ('.bbp__warn.is-1', 'group_dec_back/group_warning/icon_01', 'a s'), ('.bbp__warn.is-2', 'group_dec_back/group_warning/icon_02', 'cg s'),
        ('.bbp__warn.is-3', 'group_dec_back/group_warning/icon_03', 'cg s', {'base': .5}),
        *[(f'.bbp__wtext.is-{k}', f'group_dec_back/group_warning/text_0{k}', 'a') for k in (1, 2)],
        *boss_nums(.502, .502, .5), ('.bbp__num0.is-2', 'group_main/num_00_01', 'a', {'base': .5})]),
    # the co-op opening waits 1.4 s on the first clip, 1.4 s on the second and 1.0 s on the third
    'bm': {'root': '.bbp.is-multi', 'dialog': 'multi_boss_prepare_dialog', 'len': 3.8, 'peak': 2.75,
           'clips': [('panel_team_boss_start_in_01', 0), ('panel_team_boss_start_in_02', 1.4), ('panel_team_boss_start_out', 2.8)], 'map': [
               ('', '', 'cg'), ('.bbp__mask', 'bg_mask', 'h s'), ('.bbp__plate', 'bg_mask/bg', 'y s rgb', {'rgb': 'brightness'}), *BOSS_DEC,
               ('.bbp__rings', 'group_team/round_02', 'cg s'), ('.bbp__team:not(.is-8)', 'group_team', 'x cg'),
               *team(4, 'group_team'), *team(3, 'group_team_03'), *team(2, 'group_team_02'), *team(1, 'group_team_03', 2),
               ('.bbp__middle', f'{MIDDLE}/container_mask', 'w h'), ('.bbp__bmask', f'{MIDDLE}/container_mask/mask', 'a', {'base': .8, 'peak': 0}),
               ('.bbp__bfill', f'{MIDDLE}/container_mask/blood', 'fill'), ('.bbp__bicon', f'{MIDDLE}/container_mask/icon', 'rgb', {'rgb': 'background-color'}),
               ('.bbp__btext', f'{MIDDLE}/container_mask/text_blood', 'rgb', {'rgb': 'color'}), ('.bbp__bframe', f'{MIDDLE}/frame', 'w h a'), *boss_nums(.4, 1),
               *[(f'.bbp__cross.is-{k}', f'group_team/panel_cross/cross_0{k}', 'x y a') for k in range(1, 5)],
               ('.bbp__main', 'group_main', 'cg'), ('.bbp__frame:not(.is-r)', 'group_main/frame_left', 'x a'), ('.bbp__frame.is-r', 'group_main/frame_right', 'x a'),
               ('.bbp__icon', 'group_main/icon_boss_large', 'cg s'), ('.bbp__doctext', 'group_main/doc_text', 'a'),
               ('.bbp__info', 'boss_info', 'cg'), ('.bbp__infobody', 'boss_info/bg', 'cg s'),
               ('.bbp__small', 'panel_desc/text_title', 'a'), ('.bbp__big', 'panel_desc/text_desc', 'y a s'),
               ('.bbp__screen', 'full_line_mask', 'h')]},
    # each card's LP runs off into its blood line (`_playerHpAnimDelay` 0.55 s)
    'bp': {'root': '.bbp.is-multi', 'dialog': 'boss_prepare_player_item', 'len': 3.8, 'peak': 0, 'clips': [('panel_team_boss_player_show', .55)],
           'map': [('.bbp__plp', 'view_root/group_blood', 'cg')]},
    'e1': ending('norm_boss_win', 'panel_win_first_boss', 'battle_win_first_boss', 1.5, [
        ('.bse__plate', 'bg_mask/bg', 'y s rgb', {'rgb': 'brightness'}), ('.bse__boss', 'group_main', 'cg'), ('.bse__boss', 'group_main/icon_boss_large', 'a s'),
        ('.bse__text', 'group_main', 'cg'), ('.bse__text', 'group_main/text_desc', 'a y s'), *info('.bse__info', 'boss_info'),
        *BACK, ('.bse__glow', 'group_main/icon_boss_large/img_glow', 'a', {'abs': 1})]),
    'e2': ending('hide_boss_fail', 'panel_lose_break_one_boss', 'battle_lose_break_one_boss', 1.5, [
        ('.bse__plate', 'bg_mask/bg', 'y s rgb', {'rgb': 'brightness'}), ('.bse__back', 'group_main', 'cg'), ('.bse__back', 'group_main/icon_back', 'a s'),
        ('.bse__sp', 'group_main', 'cg'), ('.bse__sp', 'group_main/icon_boss_sp', 'a s'), ('.bse__boss', 'group_main', 'cg'), ('.bse__boss', 'group_main/icon_boss', 'a s'),
        ('.bse__text', 'group_main', 'cg'), ('.bse__text', 'group_main/text_desc', 'a y s'),
        *info('.bse__info:not(.is-sp)', 'boss_info'), ('.bse__info.is-sp', 'boss_info_sp', 'cg'), ('.bse__info.is-sp', 'boss_info_sp/bg', 'cg s'),
        *BACK, ('.bse__glow', 'group_main/icon_boss/img_glow', 'a', {'abs': 1})]),
    'e3': ending('hide_boss_win', 'panel_win_all_boss', 'battle_win_all_boss', 2.6, [
        ('.bse__plate', 'bg_mask/bg', 'y s rgb', {'rgb': 'brightness'}), ('.bse__fx', 'bg_mask/bg/effect', 'a'),
        ('.bse__win:not(.is-sp)', 'group_main', 'cg'), ('.bse__win:not(.is-sp)', 'group_main/icon_boss_normal', 'a x s'),
        ('.bse__win.is-sp', 'group_main', 'cg'), ('.bse__win.is-sp', 'group_main/icon_boss_sp', 'a x s'),
        ('.bse__text', 'group_main', 'cg'), ('.bse__text', 'group_main/img_text_win_all', 'a y s'),
        *info('.bse__info:not(.is-sp)', 'boss_info'), *info('.bse__info.is-sp', 'boss_info_sp'),
        *BACK, ('.bse__flood', 'full_line_mask/img_add', 'a rgb', {'abs': 1, 'rgb': 'background-color'}),
        ('.bse__win:not(.is-sp) .bse__glow', 'group_main/icon_boss_normal/img_glow', 'a', {'abs': 1}), ('.bse__win.is-sp .bse__glow', 'group_main/icon_boss_sp/img_glow', 'a', {'abs': 1}),
        *[(f'.bse__bar.is-{k}', f'full_line_mask/dec_0{k}', 'x y a', {'abs': 1}) for k in (1, 2)],
        ('.bse__tri', 'bg_mask/dec_triangle', 'a s'), ('.bse__tris', 'bg_mask/root_scale', 's'),
        *[(f'.bse__tris > :nth-child({k})', f'bg_mask/root_scale/dec_triangle_0{k}', 'w a', {'abs': 1}) for k in (1, 2, 3)],
        ('.bse__rays', f'{DEC}/group_line', 'cg', {'abs': 1}),
        *[r for k in range(1, 6) for r in ((f'.bse__ray:nth-child({k})', f'{DEC}/group_line/line_{k}', 'w'),
                                           (f'.bse__ray:nth-child({k}) > i', f'{DEC}/group_line/line_{k}/dec_0{k}', 'x w a', {'abs': 1, 'rest': {'x': 0, 'w': 6}}))]]),
    'e4': ending('game_over', 'panel_lose_all_out', 'battle_lose_all_out', 1.5, [
        ('.bse__plate', 'bg_mask/bg', 's'), ('.bse__main', 'group_main', 'cg x'), ('.bse__links', 'group_main/group_link_desc', 'cg x'), *LINKS,
        ('.bse__text', 'group_main/text_desc', 'x'),
        ('.bse__dec', f'bg_mask/{DEC}', 'cg w h'), *read_outs('.bse__', f'bg_mask/{DEC}'),
        ('.bse__cross', 'dec_cross', 'w h'), ('.bse__cross:not(.is-x)', 'dec_cross', 'a rgb', {'abs': 1, 'rgb': 'color'}),
        ('.bse__cross.is-x', 'dec_cross/dec_cross_2', 'a rgb', {'abs': 1, 'rgb': 'color'}),
        ('.bse__flash', 'full_line_mask', 'h'), ('.bse__flood', 'full_line_mask/img_add', 'a', {'abs': 1}), *lines('.bse__line', 'bg_mask')]),
    'ds': {'root': '.bsd', 'dialog': 'self_dead_dialog', 'clips': [('battle_lose_you_out_show', 0)], 'peak': 9, 'map': [
        *DEAD, ('.bsd__plate', 'bg_mask/bg', 's'), ('.bsd__dec', 'bg_mask/group_dec_back', 'cg w h'),
        *read_outs('.bsd__', 'bg_mask/group_dec_back'), *lines('.bse__line', 'bg_mask'),
        *[(f'.bsd__wipe.is-{k}', f'group_main/icon_text/sprite_0{k}', 'w a', {'abs': 1, 'rest': {'w': w}}) for k, w in ((1, 74), (2, 59.13))],
        ('.bsd__shadow.is-icon', 'group_main/icon_shadow', 'a'), ('.bsd__face.is-2', 'group_main/icon_2', 'cg x', {'abs': 1}),
        ('.bsd__i2', 'group_main/icon_2/bg', 'w h', {'peak': 0, 'size': 'scale'}), ('.bsd__i3', 'group_main/icon_2/face', 'a', {'abs': 1}),
        ('.bsd__face.is-1', 'group_main/icon_1_mask', 'cg w h'), ('.bsd__i4', 'group_main/icon_1_mask/face', 'a s'), ('.bsd__itext', 'group_main/icon_text', 'x a')]},
    'dh': {'root': '.bsd.is-leaving', 'dialog': 'self_dead_dialog', 'clips': [('battle_lose_you_out_hide', 0)], 'peak': 0, 'map': DEAD},
}

ATTR = {'x': 'm_AnchoredPosition.x', 'y': 'm_AnchoredPosition.y', 'w': 'm_SizeDelta.x', 'h': 'm_SizeDelta.y', 'a': 'm_Color.a', 'cg': 'm_Alpha',
        'r': 'm_Color.r', 'g': 'm_Color.g', 'b': 'm_Color.b', 'act': 'm_IsActive', 'fill': 'm_FillAmount'}


class Channel:
    """One curve over the window's whole timeline: segments (t0, t1, v0, m0, v1, m1), a held value between them."""

    def __init__(self, segs):
        self.segs = segs

    def cuts(self):
        return {t for s in self.segs for t in s[:2]}

    def at(self, t, side):
        """(value, slope) at `t`, seen from the segment on its `side` (-1 before, 1 after)."""
        segs = self.segs
        for t0, t1, v0, m0, v1, m1 in segs:
            if t0 == t1:
                continue
            if t0 < t < t1 or (t == t0 and side > 0) or (t == t1 and side < 0):
                d = t1 - t0
                u = (t - t0) / d
                if v0 == v1 and not m0 and not m1:
                    return v0, 0
                a, b, c, e = 2 * u**3 - 3 * u**2 + 1, u**3 - 2 * u**2 + u, -2 * u**3 + 3 * u**2, u**3 - u**2
                da, db, dc, de = 6 * u**2 - 6 * u, 3 * u**2 - 4 * u + 1, -6 * u**2 + 6 * u, 3 * u**2 - 2 * u
                return a * v0 + b * d * m0 + c * v1 + e * d * m1, (da * v0 + db * d * m0 + dc * v1 + de * d * m1) / d
        before = [s for s in segs if s[1] <= t]
        return (before[-1][4] if before else segs[0][2]), 0


def constant(v):
    return Channel([(0, 0, v, 0, v, 0)])


def channel(keysets):
    """keysets: [(offset, [(t, v, in slope, out slope)])] of the clips that follow one another."""
    segs = []
    for off, keys in keysets:
        if len(keys) == 1:
            keys = [keys[0], (keys[0][0] + 1e-4, *keys[0][1:])]
        if segs and segs[-1][1] < off:
            segs.append((segs[-1][1], off, segs[-1][4], 0, segs[-1][4], 0))
        if keys[0][0] > 0:
            segs.append((off, off + keys[0][0], keys[0][1], 0, keys[0][1], 0))
        for a, b in zip(keys, keys[1:]):
            step = abs(a[3]) > 1e30 or abs(b[2]) > 1e30
            segs.append((off + a[0], off + b[0], a[1], 0, a[1], 0) if step else (off + a[0], off + b[0], a[1], a[3], b[1], b[2]))
            if step:
                segs.append((off + b[0], off + b[0] + 1e-4, b[1], 0, b[1], 0))
    return Channel(segs)


def num(v, d=3):
    s = f'{v:.{d}f}'.rstrip('0').rstrip('.') if d else str(round(v))
    s = '0' if s in ('-0', '') else s
    return re.sub(r'^(-?)0\.', r'\1.', s)


def pu(v):
    return '0' if abs(v) < 5e-3 else f'calc(var(--pu) * {num(v, 2)})'


class Windows:
    def __init__(self, bundle):
        env = UnityPy.load(str(bundle))
        self.by = {o.path_id: o for o in env.objects}
        self.trees = {}
        self.objects = {}
        for o in env.objects:
            if o.type.name == 'GameObject':
                self.objects.setdefault(self.tree(o.path_id)['m_Name'], o.path_id)

    def tree(self, i):
        if i not in self.trees:
            self.trees[i] = self.by[i].read_typetree() if i in self.by else None
        return self.trees[i]

    def dialog(self, name):
        """{ path: node } and { clip name: (root path, clip) } of a prefab."""
        nodes, clips = {}, {}

        def walk(gid, path):
            go = self.tree(gid)
            node, children = {'act': 1 if go['m_IsActive'] else 0, 's': (1, 1)}, []
            for c in go['m_Component']:
                o = self.by.get(c['component']['m_PathID'])
                if not o:
                    continue
                kind, d = o.type.name, self.tree(o.path_id)
                if kind in ('RectTransform', 'Transform'):
                    children = d['m_Children']
                    node['s'] = (d['m_LocalScale']['x'], d['m_LocalScale']['y'])
                    if kind == 'RectTransform':
                        node.update(x=d['m_AnchoredPosition']['x'], y=d['m_AnchoredPosition']['y'], w=d['m_SizeDelta']['x'], h=d['m_SizeDelta']['y'],
                                    pivot=(d['m_Pivot']['x'], d['m_Pivot']['y']))
                elif kind == 'CanvasGroup':
                    node['cg'] = d['m_Alpha']
                elif kind == 'Animation':
                    for a in d['m_Animations']:
                        clip = self.tree(a['m_PathID'])
                        if clip:
                            clips[clip['m_Name']] = (path, clip)
                elif kind == 'MonoBehaviour' and d:
                    if 'm_Color' in d:
                        node.update(r=d['m_Color']['r'], g=d['m_Color']['g'], b=d['m_Color']['b'], a=d['m_Color']['a'])
                    if 'm_Padding' in d and 'm_Softness' in d:
                        node['pad'] = (d['m_Padding']['x'] + d['m_Padding']['z'], d['m_Padding']['y'] + d['m_Padding']['w'])
            nodes[path] = node
            for ch in children:
                t = self.tree(ch['m_PathID'])
                if t:
                    walk(t['m_GameObject']['m_PathID'], (path + '/' if path else '') + self.tree(t['m_GameObject']['m_PathID'])['m_Name'])

        walk(self.objects[name], '')
        return nodes, clips


def curves(clip):
    """{ (path, channel): keys } of a clip; a scale is its x."""
    out = {}
    back = {v: k for k, v in ATTR.items()}
    for cv in clip['m_FloatCurves']:
        if cv['attribute'] in back:
            out[cv['path'], back[cv['attribute']]] = [(k['time'], k['value'], k['inSlope'], k['outSlope']) for k in cv['curve']['m_Curve']]
    for cv in clip['m_ScaleCurves']:
        for ax in 'xy':
            out[cv['path'], 's' + ax] = [(k['time'], k['value'][ax], k['inSlope'][ax], k['outSlope'][ax]) for k in cv['curve']['m_Curve']]
    return out


def length(clip):
    return max(k['time'] for kind in ('m_FloatCurves', 'm_ScaleCurves', 'm_PositionCurves', 'm_EulerCurves', 'm_RotationCurves') for cv in clip[kind] for k in cv['curve']['m_Curve'])


def keyframes(chans, total, text):
    """The @keyframes body of one property whose value is `text([channel values])`."""
    cuts = sorted({0, total} | {round(t, 5) for c in chans for t in c.cuts() if 0 < t < total})
    cuts = [t for k, t in enumerate(cuts) if not k or t - cuts[k - 1] > 2e-3 or t == total]
    out = []  # (time, value text, easing to the next)

    def easing(t0, t1):
        found = None
        for c in chans:
            (v0, m0), (v1, m1) = c.at(t0, 1), c.at(t1, -1)
            d, dv = t1 - t0, v1 - v0
            if abs(dv) < 1e-4:
                if max(abs(m0), abs(m1)) * d > 2e-2 * max(1, abs(v0)):
                    return None
                continue
            y = (m0 * d / 3 / dv, 1 - m1 * d / 3 / dv)
            if found and max(abs(found[0] - y[0]), abs(found[1] - y[1])) > .02:
                return None
            found = found or y
        return found or (0, 1)

    def value(t, side):
        return text([c.at(t, side)[0] for c in chans])

    for t0, t1 in zip(cuts, cuts[1:]):
        if out and out[-1][1] != value(t0, 1):  # the value jumps here (a new clip, a switch)
            out[-1] = (t0 - 1e-3, *out[-1][1:])
        elif out:
            out.pop()
        e = easing(t0, t1)
        if e:
            out.append((t0, value(t0, 1), 'linear' if value(t0, 1) == value(t1, -1) else f'cubic-bezier(.333, {num(e[0])}, .667, {num(e[1])})'))
        else:
            n = max(2, round((t1 - t0) * FPS))
            for k in range(n):
                t = t0 + (t1 - t0) * k / n
                out.append((t, value(t, 1), 'linear'))
        out.append((t1, value(t1, -1), None))
    rows = []
    for k, (t, v, e) in enumerate(out):
        if 0 < k < len(out) - 1 and v == out[k - 1][1] == out[k + 1][1]:
            continue
        rows.append([[f'{num(t / total * 100, 2)}%'], v, e if k + 1 < len(out) and v != out[k + 1][1] and e != EASE else None])
    merged = []
    for r in rows:
        if merged and merged[-1][1] == r[1] and merged[-1][2] is None:
            merged[-1][0] += r[0]
            merged[-1][2] = r[2]
        else:
            merged.append(r)
    if len(merged) == 1:
        return None, merged[0][1]
    return ' '.join(f"{', '.join(p)} {{ {v}{f' animation-timing-function: {e};' if e else ''} }}" for p, v, e in merged), None


def build(win, spec, w):
    nodes, clips = w.dialog(spec['dialog'])
    parts = [(off, clips[c][0], clips[c][1], curves(clips[c][1])) for c, off in spec['clips']]
    total = spec.get('len') or max(off + length(c) for off, _, c, _ in parts)
    rules, frames, names, alphas = {}, [], {}, {}

    def chan(node, ch):
        keysets = []
        for off, root, _, cv in parts:
            rel = node[len(root):].lstrip('/') if node.startswith(root) else None
            keys = cv.get((rel, ch))
            if keys:
                keysets.append((off, keys))
        return channel(keysets) if keysets else None

    def rest_of(node, ch):
        n = nodes[node]
        return n['s'][0 if ch == 'sx' else 1] if ch in ('sx', 'sy') else n.get(ch, 1)

    def add(sel, node, prop, chans, text):
        body, still = keyframes(chans, total, text)
        if body is None:
            return
        if body not in names:
            names[body] = f'wc-{win}-{len(names) + 1}'
            frames.append(f'@keyframes {names[body]} {{ {body} }}')
        rules.setdefault(sel, []).append(names[body])

    for sel, node, chs, *opt in spec['map']:
        o = opt[0] if opt else {}
        if node not in nodes:
            sys.exit(f'{win}: {spec["dialog"]} has no node {node}')
        peak = min(o.get('peak', spec['peak']), total)
        side = 1 if peak == 0 else -1
        chs = chs.split()

        def pair(ch):
            c = chan(node, ch)
            fixed = (o.get('rest') or {}).get(ch[0])
            if isinstance(fixed, str):
                rest = chan(fixed, ch).at(peak, side)[0]
            else:
                rest = fixed if fixed is not None else c.at(peak, side)[0] if c else rest_of(node, ch)
            return c or constant(rest_of(node, ch)), rest, bool(c)

        moved = [ch for ch in ('x', 'y') if ch in chs and pair(ch)[2]]
        if moved:
            (cx, rx, _), (cy, ry, _) = (pair(k) if k in moved else (constant(0), 0, 0) for k in ('x', 'y'))
            add(sel, node, 'translate', [cx, cy], lambda v: f'translate: {pu(v[0] - rx)} {pu(ry - v[1])};')
        size = [ch for ch in ('w', 'h') if ch in chs and pair(ch)[2]]
        if 's' in chs or (size and o.get('size') == 'scale'):
            (cx, rx, a), (cy, ry, b) = (pair(k) for k in (('sx', 'sy') if 's' in chs else ('w', 'h')))
            if a or b:
                add(sel, node, 'scale', [cx, cy], lambda v: f'scale: {num(v[0] / (rx or 1))} {num(v[1] / (ry or 1))};' if abs(v[0] / (rx or 1) - v[1] / (ry or 1)) > 5e-4 else f'scale: {num(v[0] / (rx or 1))};')
        if size and o.get('size') != 'scale':
            for ch in size:
                c, rest, _ = pair(ch)
                k = 'wh'.index(ch)
                pad = nodes[node].get('pad', (0, 0))[k]
                css, margin, pivot = ('width', 'margin-left', 1 - nodes[node]['pivot'][0] if nodes[node]['s'][0] < 0 else nodes[node]['pivot'][0]) if k == 0 else ('height', 'margin-top', 1 - nodes[node]['pivot'][1])
                # a size the prefab gives as an offset from its parent's: the keys move ours by the same amount
                add(sel, node, css, [c], lambda v: f'{css}: calc(var(--pu) * {num(max(0, v[0] - pad), 2)}); {margin}: {pu((rest - v[0]) * pivot)};')
        if 'fill' in chs:
            add(sel, node, 'clip-path', [chan(node, 'fill')], lambda v: f'clip-path: inset(0 {num(100 * (1 - v[0]), 1)}% 0 0);')
        for ch in ('cg', 'a', 'act'):
            if ch in chs:
                c, rest, has = pair(ch)
                if has:
                    slot = alphas.setdefault(sel, {'node': node, 'chans': [], 'base': o.get('base', 1)})
                    slot['chans'].append((c, 1 if o.get('abs') or rest < .02 else rest))
        if 'rgb' in chs:
            cs = [pair(ch) for ch in 'rgb']
            if any(c[2] for c in cs):
                chans = [c[0] for c in cs]
                if o['rgb'] == 'brightness':
                    add(sel, node, 'filter', [chans[1]], lambda v: f'filter: brightness({num(v[0] / (cs[1][1] or 1))});')
                else:
                    add(sel, node, o['rgb'], chans, lambda v: f"{o['rgb']}: rgb({' '.join(num(255 * max(0, min(1, x)), 0) for x in v)});")
    for sel, a in alphas.items():
        def opacity(v, a=a):
            p = a['base']
            for x, (_, rest) in zip(v, a['chans']):
                p *= max(0, x / rest)
            return f'opacity: {num(min(1, p))};'
        add(sel, a['node'], 'opacity', [c for c, _ in a['chans']], opacity)
    return total, rules, frames


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--client')
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    data = client_path.client_root(args.client) if args.client else client_path.client_data()
    bundle = client_path.bundle(data, BUNDLE)
    if not bundle:
        sys.exit(f'no {BUNDLE} under {data}')
    w = Windows(bundle)
    out = ['/* Generated by tools/local-extract/window_clips.py from the official windows\' animation clips: do not edit, change its WINDOWS table',
           '   and run it. The windows are laid out in js/ui/phaseArt.js and js/ui/battleArt.js, their still look is in css/phase-art.css and',
           '   css/battle-art.css; how long each stays is their clip\'s length (docs/rules/ui.md 「공식 창이 뜨고 닫히는 모습」). */', '']
    for win, spec in WINDOWS.items():
        total, rules, frames = build(win, spec, w)
        root = spec['root']
        out.append(f"/* {spec['dialog']}: {' + '.join(c for c, _ in spec['clips'])}, {num(total)} s */")
        groups = {}
        for sel, names in rules.items():
            groups.setdefault(tuple(names), []).append(f'{root} {sel}'.strip())
        for names, sels in groups.items():
            out.append(f"{', '.join(sels)} {{ animation: {num(total)}s {EASE} {'infinite' if spec.get('loop') else 'both'}; animation-name: {', '.join(names)}; }}")
        out += [*frames, '']
    out.append('@media (prefers-reduced-motion: reduce) { :is(.parb, .bart), :is(.parb, .bart) *, :is(.parb, .bart) *::before { animation: none !important; } }')
    text = '\n'.join(out) + '\n'
    if args.check:
        same = OUT.exists() and OUT.read_text(encoding='utf-8') == text
        print('window-clips.css is what the clips give' if same else 'window-clips.css differs from the clips')
        sys.exit(0 if same else 1)
    OUT.write_text(text, encoding='utf-8')
    print(f'{OUT.relative_to(ROOT)}: {len(text)} bytes, {text.count("@keyframes")} keyframes')


if __name__ == '__main__':
    main()
