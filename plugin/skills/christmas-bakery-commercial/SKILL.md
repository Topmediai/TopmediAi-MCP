---
name: christmas-bakery-commercial
description: 制作圣诞烘焙品牌广告。Create a premium Christmas bakery advertisement from a product image, brand Logo and slogan. Use for /christmas-bakery-ad or Christmas product brand video requests. Design new cast and shop, use product/Logo/cast/scene/scale references, preserve the miniature tasting story with Santa dialogue and a blurred live-action brand ending, and orchestrate supported TopMediai generation.
---

# Christmas Bakery Commercial

用产品图、品牌 Logo 和准确广告语制作 30 秒圣诞烘焙广告，也可按用户要求制作 27 秒版本。

## 触发及输入

触发约定：`/christmas-bakery-ad`，不声称已注册平台命令。
自然语言：
- 使用我的产品制作一条圣诞节品牌广告。
- 使用 Christmas Bakery Commercial Skill。
- 根据我的产品图片、Logo 和广告语生成圣诞节广告视频。

必需输入：
1. 产品图片：识别外观、轮廓、层次、包装、颜色、材质与细节。图片不能证明实际厘米尺寸、配方或功效。
2. 品牌Logo：用于店内露出及最终品牌展示，保持原字形、标志、比例、颜色，不擅自重画。
3. 品牌广告语：沿用准确原文；Logo中已有清晰文本时提取，无需重复填写，缺少时只补问广告语。

仅要求创意、脚本或提示词时直接交付所需内容。请求制作成片时进入下列上传、报价、预检与生成流程。

用户明确的风格、语言、时长、模型、预算优先。先读 [workflow.md](references/workflow.md)。

## 默认创意

默认30秒、9:16写实广告，采用12镜节奏：微缩开场 → 店员递盘 → 同盘落闭合礼盒 → 精灵无声提醒 → 女精灵先尝 → 惊喜 → 交碟释放双手 → 短舞步 → 同伴举碟 → 老人品尝 → 大小靴回应 → 连续实拍品牌结尾。

只有圣诞老人有词角色对白，两句为 "Just a little slice." 和 "Four more forks, please."；非切片产品仅将第一句改为 "Just a little taste."。精灵和店员用表情、眼神、动作，不新增催促台词。结尾独立英式画外广告旁白读当前产品标题及用户广告语。默认加入原创轻盈复古圣诞Swing纯器乐背景音乐，并保留对白、旁白与自然物理/环境音；音乐在说话时压低。详读 [story-and-audio.md](references/story-and-audio.md)。

结尾不是纯色卡：同一产品、盘子、闭合礼盒在前景保持清楚，四精灵及烘焙店背景柔和虚化、保留微动。准确产品标题、完整原品牌Logo/品牌名称、用户广告语依次叠加后同屏至末帧，不切换成Logo独屏或静态海报。原Logo底色不扩成整屏底板，必要去底只处理背景，不能重画标志；不能可靠处理时说明后期缺口。

品牌定版还须遵守 [信息层级与版式](references/endcard-design.md)：产品名为主标题，图形Logo与品牌字标构成一组，类别行弱化，广告语较小且独立收尾；组内紧、组间松，产品仍为视觉主体。原Logo已有品牌名/广告语时不重复叠加。不能只列全信息或把所有文字同等堆在上方。制作故事板末格、视频提示词及后期排版前阅读该文件。

固定一位正常成人圣诞老人、一位正常成人店员、四位成人体态微型精灵（一女三男）。每项目新脸、新衣服细节和新店铺，保持青年成人、年轻讨喜、温馨时尚、圣诞氛围充足。见 [production.md](references/production.md)、[assets-and-scale.md](references/assets-and-scale.md)。

## 执行

1. 分析产品品牌，区分 visible、user_supplied、production_estimate、unknown。常规单人份无尺寸时合理估计并明示，不反复追问实测。非食品不能强套试吃。
2. 在已批准预算内准备五类基础参考：产品原图、Logo原图、角色身份、店铺/店员、比例图。身份可合并或为辨识度拆分，不固定图片张数。角色肖像展示大小不是世界尺度。不强制开场、试吃单帧或故事板；选配图只解决明确风险，不把草稿全传视频。
3. 看图检查审美、光影、产品及其尺度、精灵比例。站直老人、真膝踝可定位，四精灵空手、同地面相近景深；头顶不含帽尖对齐膝踝竖直中点。必要时分层等比合成；人工关节定位标为制作估计，不冒充实测或自动视觉验证。
4. 按模板剧情与说话人编写当前产品脚本，只换产品、品牌、广告语和必要食用方式，不擅加对白或支线；音乐沿用已封装的Christmas Swing风格。女精灵先尝，舞前交碟，四碟来源明确；老人品尝时直接切到已持一口。
5. 图片默认偏好 GPT Image 2.5 Sunburst，视频默认偏好 Seedance 2.5；以实时工具规则及用户选择为准，不静默换提供方。读 [mcp-execution.md](references/mcp-execution.md)，按实际参考顺序写 @ImageN，核对字符、时长、声音及模型能力。
6. 集中展示实际提交的一张合格参考，可为场景或比例图，无需额外制作关键帧。获取实际请求精确报价、汇总本流程已提交/修正/视频费用，等用户确认。无开场帧不阻断五类参考，必要比例或产品失败须阻断。按 [packet-contract.md](references/packet-contract.md) 保存请求与授权并运行 preflight。
7. 以有效报价和覆盖授权提交一次、跟踪原任务，未知请求不换ID自动重发。生成后预览，按 [quality-and-status.md](references/quality-and-status.md) 逐镜看图听音。不能观看或听音则标未核实，不能将完成状态说成质量合格。
8. 必要时后期叠加准确原品牌与文字；工具不支持则报告未完成项，不冒充已完成后期。交付视频、核心创意、审核边界、模型及预计费用。

## 素材与预算

仅把当前项目获授权的用户素材与审核通过的新资产用于生成。模板对白的 origin 为 template_adaptation。每个问题默认最多进行一次已授权的定向付费修正；仍失败、预算耗尽或提交状态不明时暂停新增付费工作。
