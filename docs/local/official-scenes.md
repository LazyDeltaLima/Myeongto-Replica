# Official per-stage 3D board scenes (local patch)

Moved from our former `docs/DESIGN.md` §15.1 when upstream 0.2.0 restructured its design documents (2026-10-07).
Overview and file list: `docs/LOCAL-PATCH.md` 「공식 스테이지 3D 씬」.

## Official per-stage scenes (local patch, 2026-10-06)

Correction of the 2026-09-28 finding: the EN client (hot update 2026-08-21 / 09-09) ships a **prebuilt Unity scene per
stage**: `scenes/activities/act{1,2}autochess/level_<stage>/level_<stage>.ab` (GameObjects, meshes, MeshRenderers,
static-batched "Combined Mesh (root: scene)" chunks), `…/level_<stage>/lightingdata.ab` (baked `Lightmap-N_comp_light`
RGBM + `_comp_shadowmask`, BC7 1024²) and `…_lighting_settings.ab`. No stage uses `map_autochess` (the procedural
board's atlas, the first-season look): act1 m01–m07, act2 m02 and m04 use `map_autochesssand` (desert), act2 m03
`map_kxmr` + `map_lm_center` (Kazimierz Major), act2 m01 `map_syracuse_metro`.

- Export: `tools/local-extract/scene_extract.py` (needs the client; LZ4AK via `aklz4.py`). Every active renderer is baked
  into board space (Unity tile (r,c) = Anchor (−10,−9,0) + (c, r, −height) → board (ux+10, uy+9, −uz), winding flipped)
  and merged per (material, lightmap, hidden set) → `scene/<stage>/scene.json` + `geom.bin` + `lm*.png`; theme textures
  → `scene/tex/` (Unity DXT5nm normal maps rebuilt to RGB, gloss → roughness). 14–36 groups per stage, 17–80 k
  triangles (act2 m01: 98 k). Like the board textures of upstream #186, every texture / lightmap gets a WebP copy the
  manifest lists: a material's `_MainTex` lossy (q95), every data map and the RGBM lightmaps / shadowmasks lossless
  (43 → 26 MB); `--webp` converts already-extracted PNGs without the client, `--no-webp` skips it.
- Geometry (`geom.bin` version 2, `scene_extract.py pack_geometry`): positions u16 on one grid per scene
  (`quant.pos` = origin + one span, so the mesh matrix scales uniformly and the same vertex in two groups decodes to the
  same point — no seams between groups), normals i8×4, uv0 / uv1 u16 on each group's range (`q.uv0` / `q.uv1`, folded into
  the group material's `uMainST` / `uUv1ST`), a one-colour group stores `colConst` instead of the array, indices u16 up to
  65 536 vertices (`idxType`); pos / uv1 / idx delta + zigzag + byte-shuffled (`quant.dzs`, `official.js unDzs`) so gzip
  on the wire packs them. 11 stages: 37.2 → 18.2 MB raw, 10.8 → 3.8 MB gzip (act2 m01 8.1 → 4.1 MB, gzip 2.1 → 0.71 MB);
  decode error ≤ 6·10⁻⁴ tile (position), 0.4° (normal), 5·10⁻⁵ (uv). The reader still takes version 1 (f32, u32
  indices); `--requantize` rewrites version-1 files in place without the client. act2 m01 is large because the metro
  scene is detailed (157 k vertices, no LODs and < 0.5 % duplicate vertices), not because of an export fault.
- 规程 (`act3autochess`, CN client only, 2026-11-11): its stage scene `scenes/activities/act3autochess/level_<stage>.ab`
  holds only the tile objects of the 36×55 logic map and one renderer. What the battle draws comes in three level
  prefabs, one per sub-level: `battle/prefabs/levelprefabs/activities/act3autochess/level_<stage>/level_<stage>_sub_0N`
  — the theme's meshes, the prefab's own `Lightmap-0_comp_light` / `_comp_shadowmask` (`PrefabLightmapData`: per
  renderer its lightmap index and scale / offset), its main light, a `MapGraphic` (theme, `highlandHeight` 0.4). A
  prefab's space is its sub-level's tiles: tile (r, c) at (c, r, −height) from the root, which hangs under the stage scene's `GraphicHolder`, 0.02 below the tiles' heights (`holder_anchor`: the drawn ground lies at −0.02, as in the 盟约 scenes). `export_stage`
  takes this path when the three prefabs exist (`export_stage_pieces`): the render settings and reflection come from the
  stage scene, and the pieces are cut and moved the way `tools/level-fields.mjs` `STAGE_PIECES` puts the sub-levels'
  tiles into the sim's 19×21 frame (`FRAME_PIECES`: sub_03 rows ≤ 6 stay, rows ≥ 7 up 7; sub_01 cols ≤ 10 up 7; sub_02
  cols ≥ 11 up 8, with the island around each; triangles across a cut are clipped, `clip_rect`). The part of sub_01
  right of the own field (its enemy area, what the official game shows while one field is on screen) is cut for the
  same place as sub_02's field: the two are the sides `solo` and `pair`, groups with the hidden keys `side:solo` /
  `side:pair`, and the board draws one (`official.js setSide`). The level prefabs are found by their plain bundle
  names (the CN client's files carry a hash); a stage whose scene has no mesh and whose prefabs are missing stops the
  run before anything is written. scene.json lists the pieces (`pieces`), three lightmaps (one per prefab) and the two
  sides as its hidden sets (`{ side }`). Themes: `map_autochesssand` (m01–m04, m06),
  `map_survivaloasis_city` (m05), `map_icewild` (m09, m11, `Torappu/Scene/Standard-Ice`), `map_ltny2` (m10, m12,
  `StandardBloom`) — drawn by the Standard path of `official.js`. A run on the CN client (`--cn`, or `--client` naming
  it) reads its own CAB index (`.cache/scene-cab-index-cn.json`) and writes its textures to `scene/tex/cn/`: the two
  clients ship same-named theme textures that differ (another compression; `TX_Survivaloasis_E` has a region of its
  own), and one run must not replace the textures the other client's scenes were checked with. The seams of the cuts
  show where a rock or a ledge crosses them; the three sub-levels are one island in the client only per sub-level.
  `tools/map-previews.mjs --season act3autochess` draws the briefing previews from these scenes.
- Hidden sets: the level root's `_settings` (`HIDDEN@1` left normal field, `@2` right normal field, `@3` boss field,
  `hide: 1`, `_hideBakeOffset (50,0,0)`) list the tile graphics (`_gridPos`) and props the client hides while that
  part of the map is not in play; saved inactive. Groups carry their key and `scene.json hidden[key].tiles`; the
  renderer shows a set while its rect overlaps a built area (normal → @1, 联防 → @1 + @2, boss → @3).
- Heights: the level's `_mapSettings.highlandHeight` (desert 0.4, Kazimierz 0.3) is the one height of every HIGH tile
  (forbidden, separators, bench pads). While a stage is drawn from its scene the app passes it as
  `stage.highlandHeight`; `render/style.js tileTop` makes `tiles.js` / `layout.js` / bench placement use it.
- Rendering: `render/board3d/official.js` (one ShaderMaterial per material / lightmap, and per group for version-2
  geometry). **Gamma space** like the client (globalgamemanagers PlayerSettings `m_ActiveColorSpace` 0 = Gamma): textures
  and material / light colours are used as stored (`NoColorSpace`, no sRGB → linear) and the result is written without
  `colorspace_fragment`. The lit scene shaders (`Torappu/Scene/StandardRealtimeShadow`, `…/Standard`) carry Unity
  Standard's property set, so they follow `BRDF1_Unity_PBS` in gamma space: dielectric specular 0.2209
  (diffuse × 0.779), Disney diffuse, GGX + Smith joint with the square-rooted specular term, surface reduction
  1 − 0.28·r·pr, smoothness from `_MetallicGlossMap` × `_GlossMapScale` (else `_Glossiness`; the export keeps no
  metallic — ≈ 0 in every theme map); gi.diffuse = the RGBM lightmap decoded the gamma way, 5·a·rgb (`m_LightmapFormat` 2;
  the lighting settings bake indirect × 4, `m_UsingShadowmask`), the mixed main light × N·L × its shadowmask on top;
  gi.specular = the scene's reflection (`scene.json reflection`: the island's baked ReflectionProbe — act2 m01 / m03 —
  else RenderSettings' generated skybox reflection × `m_ReflectionIntensity`; mean colour per cube face, RGBM decoded
  5·a·rgb) along the reflected view. `_HG_VERTEX_COLOR_BLEND_ON` covers the albedo with `_BlendColor` by the
  vertex colour over `_BlendRangeCtrl.xy` × `_BlendStrength` (vertex-painted sand; the noise terms are not read) — the
  plain sand floors and half-covered patterned tiles of the official screenshots. Normal maps through a screen-space
  tangent frame, alpha test / blend per keyword, the shared focus falloff; a simplified StylizedWater
  (`_DeepWaterColor` × `_WaterColor` × `_WaterColorIntensity` at the deep colour's alpha over the sea floor);
  `DynamicWaterTile` tide warnings hidden). Before 2026-10-06 the maths ran in linear space (sRGB textures, the
  linear-space RGBM decode 34.49·a^2.2, `_BlendColor` × 2 as a tint): every product came out darker and more
  saturated — the desert sand orange-brown and grimy, the water vivid cyan. Measured on act1 m03 against a KR
  client battle frame at the same camera (mean RGB): walkway 191/180/167 (official 191/179/166), floor 216/186/139
  (208/176/132), rock blocks 192/149/103 (200/153/106), open water 34/61/71 (38/61/73). `BoardScene` loads the scene per stage (`opts.loadOfficial`)
  and keeps the procedural board until it arrives; with a scene it skips the procedural tiles, background and terrain
  water but keeps devices, gates, field edges and terrain FX. `?officialBoard=0` forces the procedural board.
- Devices (2026-10-06, maintainer report: the 射击台 tiles of act1 m03 / m06 looked like fenced ground and undeployable marks):
  the scene holds only their sockets — the client instantiates the level's traps (`trap_1106_achplat` 射击台,
  `trap_1105_accrate` 阻隔工事) at run time from their prefabs (pkgrps/btl_pfb_tokens_*.ab
  `<key>/Graphic/Mesh/<key>`, meshes / textures in arts/maps/common/trap). With the official scene the procedural board
  mesh, where the 射击台 slabs lived, is not drawn, so they were missing. `scene_extract.py --devices` exports both
  models to `scene/devices` (scene format v2, board offsets from the tile centre, `devices[key].top` = the standing
  plate: 射击台 0.393 under its 0.465 rim); `loadOfficialScene` loads them with every stage and `built.devices` builds
  them, shaded like Torappu/Scene/Trap/Shadow (`albedo × (_Ambient + _Diffuse · N·L · main light)`, no lightmap —
  [ASSUMED] from the material's properties). BoardScene places a 射击台 on each active platform tile and the 阻隔工事
  model for the static and battle crates (`createDevice` switches once the scene is built); the app sets
  `stage.platformHeight` (style.js `tileTop('platform')`), so units on a 射击台 stand on its plate. The “双眼皮”
  turret keeps the procedural crate (no prefab root in the token packs). The 土石结构 mound (act1 m06 `trap_032_mound`,
  2026-10-18) is the fourth model: the wall's nine Unlit/Texture pieces plus the strengthened mesh effect its m06 level
  starts with (`S_desert_wall_02_start_Mesh` at SpecialPoint0, scene_extract.py `DEVICE_EFFECT_MESHES`), 0.91 high; nobody
  stands on it (an obstacle), so it adds no standing height.
  特制水上平台 (`trap_040_canoe`, 战场#05's 64 water platforms; upstream 205f3bb7 found them missing on the scene) is the
  third model (boat + an alpha-blended shadow quad, deck 0.133 under its 0.153 rim, hull to −0.079 under the water line;
  pkgrps/btl_pfb_tokens_0.ab): one on each active water platform tile, units stand on the deck (`stage.waterPlatformHeight`
  → render/tiles.js devH; the procedural slab stays 0.2). 封印的地面 (`trap_1107_acblock`, 战场#06) has no renderer in its
  prefab (an empty Graphic: it only sets the tile options and destroys itself), so nothing is drawn for it on a scene —
  upstream draws a procedural slab there instead.
- Not done: the StylizedWater shader is approximated (one deep colour: no depth-based shallow colour near the shore — the
  official water turns teal-green there —, no shore foam, caustics or sky reflection); the
  tide (act2 m04 涨潮控制) does not move the water or toggle the warning tiles yet; static crates / blowers are still
  our devices (the scenes do not contain them).

---

