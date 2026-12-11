# 实际请求检查包 （本地）

保存UTF-8 packet.json，所有素材路径相对packet目录、不得越界。使用 Python 3.9 或更高版本，从技能目录运行 `python3 scripts/preflight.py packet.json`（Windows 可用 `py -3`）。退出0只表示离线声明与文件结构一致，不证明视觉、声音、授权或账号真实性。

## 基础字段

project_id 当前项目；target_seconds 默认30，用户27秒分支填27；reference_policy=project_specific。
prompt 为实际 outgoing content，prompt_sha256 为其UTF-8 SHA256。
video_request 是传 estimate_video_cost 的完整真实参数：content与prompt逐字相同、reference_images逐项相同，real_duration=target_seconds；包含实时目录核实的整数 model_type/mode/duration/aspect_ratio、generate_audio=true、operation=reference_to_video或omni_reference_to_video。不可把duration枚举当秒数。

assets 每项有 asset_id、class(C用户/D本项目)、project_id、path、sha256（本地上传前字节）、approved、review_evidence、parents、covers。记录必要祖先，来源链不含旧项目或A媒体。文件名不能洗掉来源。
reference_order 按真实顺序列asset_id，与reference_images一一对应，后者为当前账号上传回执的 reference_image_id/type。
upload_records 记录 asset_id、reference_image_id、sha256、project_id，回执转码哈希另记service_normalized_sha256，不与本地哈希混用。跨账号重传，不分发旧ID/凭据。
prompt @ImageN 覆盖所有实际参考且不越界。

基础覆盖：product、logo、santa、elf_lead（女精灵）、elf_helper、elf_reaction、elf_leader、employee、scene、scale。多项可由同图covers，不固定五张。opening、interaction等单帧不强制；实际加入则须同等审核与上传映射。没有opening不能单独阻断。

reviews 必须分别含 aesthetics、scale、lighting、product、product_scale、interaction，approved=true并写真实 evidence。interaction可据脚本/道具设计通过，注明并非动作验证，不要求额外图。
scale另需 knee_and_ankle_visible/same_ground_and_depth/santa_standing/elves_empty_handed=true。人工关节标定明示估计。
product_scale另需 basis=user_supplied或production_estimate，以及 dimensions_or_relative_size，不能编实测。

## 剧情与声音字段

brand = {"name":"当前准确品牌","slogan":"用户准确广告语"}；
product_title = 当前准确产品展示名称，必须在prompt。
audio.voiceover = {"enabled":true,"accent":"British English","lines":["与product_title完全相同","与brand.slogan完全相同"]}。
实际prompt明确 OFF-SCREEN BRAND VOICEOVER、British English，写完整真实旁白文本，不能留模板变量或旧产品。品牌名称须出现在实际prompt，并在原Logo/字标中可读。
audio.music = {"enabled":true,"style":"light_vintage_christmas_swing","bpm":108,"meter":"4/4","instrumental":true,"duck_under_speech":true,"evidence":"实际prompt包含原创纯器乐风格、稀疏编配、对白和旁白时压低音乐"}。用户明确要求静音BGM或其他风格时记录override_evidence。generate_audio仍为true，不能因纯音乐提示中的no narration而删广告旁白。

dialogue 两项记录project_id、speaker=santa、purpose、text、start、end、origin。
first_order 的text为 "Just a little slice." 或非切片适配 "Just a little taste."；
extra_forks 的text为 "Four more forks, please."。
origin可template_adaptation（本技能模板）、project_written、user_supplied，不可source_case或旧项目。
两句都要在prompt；精灵/店员不得有词对白。用户明确改台词/说话人时，提供 story_override_evidence，并同步剧情/声音审查；不能自行将失败图引起的构图改动当对白变更授权。

endcard = {
"background":"blurred_live_action_shop",
"product_visible":true,
"continuous_video":true,
"brand_overlay":true,
"accumulative_graphics":true,
"same_narrative_product":true,
"evidence":"实际prompt怎样保证同盘同盒产品清晰、后景虚化微动、品牌名/标题/广告语依次叠加保持；禁止纯色卡"
}。
这些字段是宿主设计审核声明，不是机器视觉证明。用户要求不同结尾时需 endcard_override_evidence 说明，不能静默切纯色。

## 集中授权绑定

production_gate 含：
preview_asset_id（实际reference_order内任一已审核参考，不一定opening）、
preview_sha256（同本地资产）、
quote_id、plan_id（正式工具实际回执）、
estimated_flow_credits（review_generation_plan完整已知Credits总额，含图片/失败/修正项）、
approval。

approval.status=user_confirmed，附真实 evidence；
preview_sha256、request_sha256、quote_id、plan_id、estimated_flow_credits与gate/实际请求一致。
request_sha256 = SHA256(UTF8 json.dumps(video_request, sort_keys=True, separators=(',',':'), ensure_ascii=False, allow_nan=False))，可用scripts/preflight.py的request_digest。
只有当前会话确有跳过确认或预先授权才status=prior_explicit_authorization，并写scope_evidence；不伪造同意。无变更报价续期关联原同意和新回执，扩大范围重新确认。
检查器不验证回执是否实时有效、不证明用户真的同意；宿主仍需核对正式工具和会话。
