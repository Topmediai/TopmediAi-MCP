# 调用 TopMediai

查看 `get_service_status` 和 `get_generation_capabilities`。按用户选择及当前操作的模型目录核实参考图数量、时长、画幅、提示词长度和声音选项。模板偏好 GPT Image 2.5 Sunburst 和 Seedance 2.5；若不支持所需条件，向用户说明并确认调整。默认整段 30 秒，明确指定时为 27 秒。用目录中的 duration 枚举和对应 real_duration 秒数报价。

1. 在当前项目授权范围内准备产品、Logo、角色、店铺及比例参考。展示并审核实际素材，记录本地文件 SHA-256 与来源。素材上传到外部存储后可能公开可访问。
2. 对获授权的 PNG/JPEG 调用 `upload_reference_image`，传入位于专用上传目录内的 file_path。保存当前账号返回的 reference_image_id。按实际顺序构造 reference_images，并让提示词里的 @ImageN 对应每张参考。
3. 将完整视频实参同时用于 `estimate_video_cost` 和 packet.video_request。使用 `review_generation_plan` 汇总待提交报价、已提交的参考图及修正费用。向用户展示一张实际审核图、剩余步骤及流程预计积分。展示金额取自 display.estimated_costs、display.balances 和 estimated_totals。未知费用保持未知。
4. 按 [packet 契约](packet-contract.md) 记录预览、请求摘要、有效报价、计划及本次对话的授权。运行本地预检并检查退出码。用户明确更改确认偏好时按其适用范围和工具规则执行。输入、顺序或价格变化时重新核对报价和授权。
5. 用稳定的 request_id 和所需预算提交一次。保存 task_handle，按工具返回的间隔调用 `get_generation_task` 跟踪原任务。遇到超时或未知状态时查询同一任务。生成完成后使用 `preview_video_task` 并交付返回的链接，按实际可核实的媒体信息报告时长。
6. 对照 [质量审核](quality-and-status.md) 逐镜观看、听音。需要后期合成的品牌内容、混音或字幕应记录实际完成状态。再次付费修正前说明问题、拟修正内容及新增报价。
