# Windows 开发环境安装记录

> 安装日期：2026-10-27（北京时间）  
> 开发系统：Windows 10 专业版 64 位（10.0.19045）  
> 安装范围：前端、Go 后端和 C/C++ 仿真程序的本地开发工具。PostgreSQL 暂缓安装。

## 1. 最终工具链

| 用途 | 工具 | 已验证版本 | 安装来源 |
| --- | --- | --- | --- |
| 前端运行与包管理 | Node.js LTS / npm | Node.js `24.22.1`；npm `11.19.1` | `OpenJS.NodeJS.LTS`（winget） |
| Go 后端 | Go | `1.27.0 windows/amd64` | `GoLang.Go`（winget） |
| C/C++ 编译器 | WinLibs MinGW-w64 GCC/G++（UCRT、POSIX threads、SEH） | GCC/G++ `16.2.0` | `BrechtSanders.WinLibs.POSIX.UCRT`（winget） |
| C++ 构建配置 | CMake | `4.4.4` | `Kitware.CMake`（winget） |
| C++ 构建执行 | Ninja | `1.13.2` | `Ninja-build.Ninja`（winget） |
| 编辑器 | Visual Studio Code | `1.112.0 x64`（安装前已存在） | 用户级安装 |
| 版本管理 | Git | `2.53.0.2`（安装前已存在） | 机器级安装 |

Visual Studio IDE 和 Visual Studio Build Tools 均未安装。C/C++ 使用 MinGW-w64，因此 VS Code 只是编辑器和调试入口，不依赖 Visual Studio IDE。

## 2. VS Code 扩展

| 扩展 | 版本 | 用途 |
| --- | --- | --- |
| `ms-vscode.cpptools` | `1.32.2` | C/C++ 语义分析和调试支持 |
| `ms-vscode.cmake-tools` | `1.23.52` | CMake 配置、构建与运行 |
| `golang.go` | `0.52.2` | Go 编辑、格式化、测试和调试 |
| `dbaeumer.vscode-eslint` | `3.0.34` | TypeScript/React ESLint 集成 |

React、TypeScript、Vite、Ant Design、ECharts、Gin 等属于项目依赖，不做全局安装；创建具体工程后写入 `package.json` 或 `go.mod`，以便版本锁定和复现。

## 3. PATH 配置

Node.js 和 Go 安装器已写入机器 PATH。以下目录已追加到当前用户 PATH：

```text
%LOCALAPPDATA%\Microsoft\WinGet\Packages\Kitware.CMake_Microsoft.Winget.Source_8wekyb3d8bbwe\cmake-4.4.4-windows-x86_64\bin
%LOCALAPPDATA%\Microsoft\WinGet\Packages\Ninja-build.Ninja_Microsoft.Winget.Source_8wekyb3d8bbwe
%LOCALAPPDATA%\Microsoft\WinGet\Packages\BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\mingw64\bin
```

安装完成前已经打开的终端和 VS Code 不会自动获得新 PATH。关闭后重新打开即可，不要求重启 Windows。

## 4. 验证结果

已完成以下实际验证：

- `node --version` 和 `npm.cmd --version` 正常返回版本。
- `node -e` 成功执行 JavaScript，输出 `node-smoke-ok`。
- `go version` 正常，`go test fmt` 通过，证明 Go 工具链可以编译和运行标准库测试。
- `cmake --version`、`ninja --version`、`gcc --version` 和 `g++ --version` 正常。
- 使用 `g++ -std=c++20` 从标准输入编译临时程序并执行成功，输出 `cpp-smoke-ok`；临时可执行文件随后删除。
- VS Code 已识别上述四个开发扩展。

CMake 与 Ninja 的完整项目级联调将在创建 `simulation/` 最小工程时验证。本次未创建 React、Go 或 CMake 项目，也未下载项目依赖。

## 5. 安装过程记录

1. 初始检查仅发现 Git 和 VS Code，Node.js、Go、CMake、Ninja、GCC/G++、PostgreSQL 均不可用。
2. 使用 winget 安装 Node.js LTS 和 Go，安装成功。
3. CMake 第一次从 GitHub 下载时发生 `0x80072efd` 网络错误，第二次重试成功。
4. Ninja 安装成功。
5. 最初尝试安装 Visual Studio 2022 Build Tools 的 C++ 工作负载，安装器以退出码 `1602` 取消，确认未安装该包。
6. 根据开发选择改用 WinLibs MinGW-w64。第一次下载在网络停滞后人工中止，第二次下载、哈希校验、解压和安装成功。
7. 将 CMake、Ninja 和 WinLibs 目录加入用户 PATH，验证版本和 C++20 编译。
8. 安装并核对 VS Code 扩展。
9. PostgreSQL 17 安装向导曾启动但由用户中止；检查确认软件包、Windows 服务和相关安装进程均不存在。数据库安装按用户要求延期。
10. C++ 第一次烟雾测试因 PowerShell 测试字符串未生成真实换行而失败；修正测试命令后编译和运行成功，确认不是编译器故障。

## 6. 后续事项

- 创建前端工程时，用项目本地依赖安装 React、TypeScript、Vite、Ant Design 和 ECharts。
- 创建 Go 工程时，在 `go.mod` 中引入 Gin 和数据库驱动。
- 创建 C++ 工程时，用 `CMakePresets.json` 固定 Ninja 生成器和 MinGW-w64 编译器。
- 在开始数据持久化开发前安装 PostgreSQL，并通过未提交到版本库的本地环境变量保存连接密码。
- 正式 Linux 交付环境需要重新构建 Go 和 C++ 程序并执行同等级验证。
