# 知途 Android

工程使用 Android 系统 WebView 展示服务器上的工作台。桌面浏览器和 App 访问同一个服务时，用同一账号登录即可读取相同数据。页面重新加载后获取服务器更新，WebView 的会话与手机浏览器独立。需要联网。

## 本地调试

1. 使用 JDK 17 或 21、Android SDK 36 和项目内 Gradle Wrapper。设置 JAVA_HOME 和 ANDROID_HOME。
2. 确认电脑原工作台 http://127.0.0.1:5173/workspace/home 可访问。原服务未启动时，可在仓库根执行 pwsh -File scripts/dev/dev-up.ps1 -Mode Script。不要重置数据库。
3. 在 apps/android 执行 `.\gradlew.bat assembleDebug`。连接已授权的 Android 调试设备，执行 `adb install --no-streaming -r build/outputs/apk/debug/ZhiTu-debug.apk`。
4. 执行 `adb reverse --no-rebind localabstract:zhitu_workspace_5173 tcp:5173`。多台设备时在 adb 后添加 -s 和设备编号。用 `adb reverse --list` 核对映射。启动知途并用原工作台账号登录。
5. 调试版在手机回环地址 127.0.0.1:5173 接收 WebView 请求，经设备内部套接字连接电脑。电脑原服务、ADB 连接和映射都需保持可用。若连接中断，恢复 ADB 后检查映射，缺失时重复第 4 步并重新连接。只在受信任的调试设备使用。结束调试可执行 `adb reverse --remove localabstract:zhitu_workspace_5173`。

5180 网页预览仍使用独立空库。以上调试版不再使用该预览库。正式包不包含本地转发逻辑。

## 正式发布

配置 HTTPS 服务域名和同源 /api/v1 代理，在后端允许该来源。执行 `.\gradlew.bat assembleRelease -PzhituOrigin=https://example.com`，将示例域名替换为实际服务域名。发布签名需单独配置并保管。预览包与正式包使用不同应用 ID。

验收时在桌面和手机上用同一测试账号交叉创建与读取计划，验证时间线、日记、文件选择、画布触控、系统返回、断网重试和重启后会话恢复。
