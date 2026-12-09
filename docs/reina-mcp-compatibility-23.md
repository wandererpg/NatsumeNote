# ReinaManager 第 23 次迁移兼容修复

日期：2026-12-09。所有改动位于 NatsumeNote，未修改 ReinaManager。

## 根因与源码核对

用户选中的实际数据库包含 `m20261106_000023_cover_assets`，旧适配器白名单仅到第 22 次迁移（`m20261006_000022_nextmoe_oauth`），因此在连接阶段报 `SCHEMA_UNSUPPORTED`，尚未读取游玩会话。此次报错不代表游玩记录损坏。

增量核对官方提交 `a1e58f747e9fab435c94c7a0b9471df36d09faae`（`feat(covers)!: add source priority and UUID assets`）：

- [第 23 次迁移](https://github.com/huoshen80/ReinaManager/blob/a1e58f747e9fab435c94c7a0b9471df36d09faae/src-tauri/migration/src/m20261106_000023_cover_assets.rs) 新增 `cover_assets` 封面资产表及唯一索引 `idx_cover_assets_custom_game`，将 `games.custom_data.image` 迁入 `cover_assets` 并移除该 JSON 字段，同时为 `game_sources.data.image` 登记云端封面记录。不改变桥接读取的作品名称/标签、来源、会话、统计列及秒/分钟语义。
- `migration/src/lib.rs` 注册了该迁移。
- `entity/game_sessions.rs`、`entity/game_statistics.rs`、`game/monitor/session.rs`、`entity/games.rs`、`entity/game_sources.rs` 与第 22 次核对提交内容一致（比较时规范化换行）。
- 迁移文件 SHA-256：`a333040f6ade79e00901eaeaec548c66ed78eb8835ca2531f323c1c7cdc8365c`。

只扩充这一条已核实的迁移白名单；所需表/列、类型、主键和未知迁移检查保持有效。NatsumeNote 不执行该迁移，不读取或迁移封面资产表，不向来源写入数据，也未复制官方实现代码。

## 验证

- 用合成第 23 次迁移布局先复现相同失败，再验证连接、作品读取、记录分钟数与来源累计独立、源文件字节不变。既有第 22 次及更早布局和未知迁移拒绝测试继续通过。
- 完整渲染/主进程单元测试、类型检查、资源校验与生产构建全部通过。
- 原生 Electron → 官方 MCP → 独立查询进程的 smoke 改用合成第 23 次迁移库，验证完整连接链路、分页、标签筛选与只读保证。
- 经用户明确提供路径后，对实际库只读检查了结构、迁移版本、连接及全部作品会话可读性；修复后 `readable: true`，检查前后文件 SHA-256 完全一致。未打印作品名称、游玩会话或账号内容，未写入或备份实际库。

使用开发版时须退出并重新启动 NatsumeNote，使主进程加载修复；若使用已安装的旧版 EXE，需重新打包安装。
