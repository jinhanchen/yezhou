using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32.SafeHandles;

internal static class LocalApp
{
    const string BadPath = "请输入本机固定磁盘上 .exe 或 .lnk 文件的完整路径。";
    const string BadLink = "快捷方式必须直接指向本地程序且不带参数，请改用 .exe 的完整路径。";
    const string BadProgram = "请选择本机已安装的应用程序。暂不支持脚本、终端和命令解释器。";
    static readonly Regex Tools = new Regex(
        @"\A(?:cmd|conhost|wt|windowsterminal|powershell(?:_ise)?|pwsh|wscript|cscript|mshta|msiexec|regsvr32|rundll32|wmic|wsl|bash|sh|zsh|node|deno|bun|py|pythonw?[\d.]*|javaw?|perl|ruby|php|dotnet|orbitlauncher)\.exe\z",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    internal static string Resolve(string path)
    {
        if (!path.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase)) return path;
        using (FileStream file = ReadLocal(path, ".lnk"))
        {
            Launcher.Require(file.Length <= 1024 * 1024, BadLink);
            return Shortcut(new BinaryReader(file).ReadBytes((int)file.Length));
        }
    }

    // Read only MS-SHLLINK's local LinkInfo. Never let Explorer resolve a network share, an
    // environment variable, an embedded shell item, an icon or command-line arguments.
    internal static string Shortcut(byte[] b)
    {
        Launcher.Require(b.Length >= 0x4E && BitConverter.ToUInt32(b, 0) == 0x4C &&
            BitConverter.ToString(b, 4, 16) == "01-14-02-00-00-00-00-00-C0-00-00-00-00-00-00-46", BadLink);
        int flags = BitConverter.ToInt32(b, 20);
        const int hasLinkInfo = 2, arguments = 0x20, ignoreLinkInfo = 0x100,
            runSeparately = 0x400, installer = 0x1000, otherUser = 0x2000;
        Launcher.Require((flags & hasLinkInfo) != 0 &&
            (flags & (arguments | ignoreLinkInfo | runSeparately | installer | otherUser)) == 0, BadLink);
        int start = 0x4C + ((flags & 1) == 0 ? 0 : 2 + BitConverter.ToUInt16(b, 0x4C));
        Launcher.Require(start <= b.Length - 28, BadLink);
        int size = BitConverter.ToInt32(b, start), header = BitConverter.ToInt32(b, start + 4);
        Launcher.Require(size <= b.Length - start && (header == 28 || header >= 36) && size > header &&
            BitConverter.ToInt32(b, start + 8) == 1 && BitConverter.ToInt32(b, start + 20) == 0, BadLink);
        bool wide = header >= 36 && BitConverter.ToUInt32(b, start + 28) != 0;
        Func<int, string> field = offset =>
        {
            int rel = BitConverter.ToInt32(b, start + offset);
            Launcher.Require(rel >= header && rel < size, BadLink);
            int step = wide ? 2 : 1;
            for (int pos = rel; pos <= size - step; pos += step)
                if (b[start + pos] == 0 && (!wide || b[start + pos + 1] == 0))
                    return (wide ? new UnicodeEncoding(false, false, true) : Encoding.Default)
                        .GetString(b, start + rel, pos - rel);
            throw new InvalidDataException(BadLink);
        };
        return field(wide ? 28 : 16) + field(wide ? 32 : 24);
    }

    internal static FileStream ReadLocal(string path, string extension)
    {
        Launcher.Require(path.Length < 260 && Regex.IsMatch(path, @"\A[A-Za-z]:\\") &&
            path.EndsWith(extension, StringComparison.OrdinalIgnoreCase) &&
            !Regex.IsMatch(path.Substring(3), @"[\p{Cc}\p{Cf}\p{Zl}\p{Zp}/:""<>|?*]"), BadPath);
        string current = path.Substring(0, 3);
        Launcher.Require(new DriveInfo(current).DriveType == DriveType.Fixed, BadPath);
        foreach (string part in path.Substring(3).Split('\\'))
        {
            Launcher.Require(part.Length > 0 && !part.EndsWith(".") && !part.EndsWith(" ") &&
                !Regex.IsMatch(part, @"\A(?:con|nul|prn|aux|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|\z)",
                    RegexOptions.IgnoreCase | RegexOptions.CultureInvariant), BadPath);
            current = Path.Combine(current, part);
            Launcher.Require((File.GetAttributes(current) & FileAttributes.ReparsePoint) == 0, BadPath);
        }
        return new FileStream(current, FileMode.Open, FileAccess.Read, FileShare.Read);
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern uint GetFinalPathNameByHandle(SafeFileHandle handle, StringBuilder name, uint size, uint flags);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern SafeFileHandle CreateFile(string file, uint access, uint share, IntPtr security,
        uint disposition, uint flags, IntPtr template);

    internal static string CheckedExecutable(FileStream file)
    {
        var canonical = new StringBuilder(512);
        uint length = GetFinalPathNameByHandle(file.SafeFileHandle, canonical, 512, 0);
        Launcher.Require(length > 4 && length < 512 && canonical.ToString().StartsWith(@"\\?\") &&
            String.Equals(canonical.ToString().Substring(4), file.Name, StringComparison.OrdinalIgnoreCase), BadPath);
        string path = canonical.ToString().Substring(4);
        // Require an installed program. Do not bypass the shell's downloaded-file warning.
        using (var zone = CreateFile(path + ":Zone.Identifier", 0, 7, IntPtr.Zero, 3, 0, IntPtr.Zero))
        {
            int error = Marshal.GetLastWin32Error();
            Launcher.Require(zone.IsInvalid && error == 2, "请使用已安装的本机程序。无法直接启动下载文件。");
        }
        var pe = new BinaryReader(file);
        Launcher.Require(file.Length >= 64 && pe.ReadUInt16() == 0x5A4D, BadProgram);
        file.Position = 60;
        int header = pe.ReadInt32();
        Launcher.Require(header >= 64 && header <= file.Length - 24, BadProgram);
        file.Position = header;
        Launcher.Require(pe.ReadUInt32() == 0x4550, BadProgram);
        file.Position = header + 22;
        Launcher.Require((pe.ReadUInt16() & 0x2002) == 2 && !Tools.IsMatch(Path.GetFileName(path)) &&
            !Tools.IsMatch(FileVersionInfo.GetVersionInfo(path).OriginalFilename ?? ""), BadProgram);
        file.Position = 0;
        return path;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct StartupInfo
    {
        public int Size;
        public IntPtr Reserved, Desktop, Title;
        public int X, Y, XSize, YSize, XCountChars, YCountChars, FillAttribute, Flags;
        public short ShowWindow, Reserved2Size;
        public IntPtr Reserved2, StdInput, StdOutput, StdError;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct ProcessInfo { public IntPtr Process, Thread; public uint ProcessId, ThreadId; }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern bool CreateProcess(string application, StringBuilder command, IntPtr processSecurity,
        IntPtr threadSecurity, bool inheritHandles, int flags, IntPtr environment, string workingDir,
        ref StartupInfo startup, out ProcessInfo process);

    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr handle);

    internal static void Start(string path)
    {
        // Explicit applicationName, argv[0] only. The target cannot inherit Chrome's native messaging pipes.
        var info = new StartupInfo { Size = Marshal.SizeOf(typeof(StartupInfo)) };
        ProcessInfo process;
        Launcher.Require(CreateProcess(path, new StringBuilder("\"" + path + "\""), IntPtr.Zero, IntPtr.Zero,
            false, 0, IntPtr.Zero, Path.GetDirectoryName(path), ref info, out process),
            "无法打开程序，请检查应用是否可用。需要管理员权限的程序不受支持。");
        CloseHandle(process.Thread);
        CloseHandle(process.Process);
    }
}
