# 页舟 · Windows 本机应用助手（可选）

普通安装可跳过全部步骤。仅在用户需要启动本机应用并同意注册助手时运行安装命令。Chrome 里的扩展名为「页舟 · 新标签页」。为兼容原安装，Windows 确认框仍显示「Orbit · 确认本机应用」，本机目录和通信名称也保留 Orbit。

助手用于在 Windows 上从页舟打开你确认过的本机应用。无需管理员权限，无常驻进程。Chrome 每次请求时启动助手，处理完一条消息就退出。

## 安装和验证

在 64 位 Windows 10 或 11 上使用系统自带的 .NET Framework 4.8 和 PowerShell。打开 Chrome 的扩展程序管理页，进入「页舟 · 新标签页」详情，核对当前个人资料的扩展 ID（32 个小写字母 a 到 p）。请勿使用测试 ID。进入本目录后运行下列命令，按提示填入这个 ID。

~~~powershell
.\Test.ps1
~~~

测试全部通过，且确认要为当前用户注册后，再运行安装命令。

~~~powershell
.\Install.ps1 -ExtensionId (Read-Host 'Chrome extension ID')
~~~

测试会在本目录的 .checks 文件夹编译并验证助手，使用模拟的确认按钮和启动动作验证授权流程。测试会读取系统记事本的文件信息，不会打开它或修改注册表。

安装脚本在当前用户的 %LOCALAPPDATA%\OrbitLauncher\扩展ID 文件夹中编译程序并写入清单。它只注册当前用户的 HKCU\Software\Google\Chrome\NativeMessagingHosts\com.orbit.launcher，清单只允许该 ID 的扩展连接。若解压缩扩展移到了其他位置，请先核对新 ID 和现有注册项。安装脚本遇到其他路径的现有注册项会停止，避免覆盖。

## 使用

1. 在页舟的右上角点铅笔，再点「添加小组件」，选择「本机应用」，输入本地 .exe 或 .lnk 的完整路径。可以使用文件属性中的路径，例如 C:\Windows\System32\notepad.exe。
2. 首次使用时按 Chrome 提示允许与本机应用通信。Windows 确认框会显示最终程序的完整路径，核对可信后再同意。绑定时不会打开程序。
3. 以后点击小组件即可打开已绑定的程序。程序更新、移动或换机后，请右键编辑小组件并重新确认。快捷方式在绑定时解析一次，后来修改快捷方式不会让小组件改为启动另一个程序。

仅支持固定磁盘上已安装的程序和直接指向此类程序的普通快捷方式。不支持带命令行参数的快捷方式、脚本、常见命令解释器、网络路径、目录联接、需提升权限的目标或带下载区域标记的程序。遇到复杂快捷方式时，请填写已安装程序的 .exe 完整路径。只绑定来源可信且已正确安装的程序。

## 授权与停用

每个绑定使用单独的随机编号，助手只接受编号来打开程序。它使用 Windows 当前用户的数据保护机制保存最终路径和文件指纹。程序内容改变后需重新绑定。助手保留的 .binding 文件和原有授权只在本机有效。页舟的 JSON 备份不包含这个随机编号或本机路径。

停用助手时，可在 Chrome 的扩展程序管理页停用页舟。若要彻底注销助手，请先核对上述注册项确实指向安装目录内的 com.orbit.launcher.json，再移除该项及对应安装目录。移除安装目录也会移除该目录内的所有本机授权。

技术参考见 [Chrome 原生消息通信](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) 和 [Microsoft Windows 快捷方式文件格式](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-shllink/16cb4ca1-9339-4d0c-a68d-bf1d6cc0f943)。
